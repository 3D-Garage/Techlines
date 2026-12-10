import assert from "node:assert/strict";
import test from "node:test";
import { once } from "node:events";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createCustomFoxpostQuoteRouter } from "../routes/customFoxpostQuoteRoutes.js";
import CustomFoxpostQuote from "../models/CustomFoxpostQuote.js";
import { estimateCustomFoxpost, readCustomFoxpostTariff } from "../services/customFoxpostPricing.js";

const start=Date.parse("2026-03-01T00:00:00Z");
const config={version:"test-1",currency:"HUF",rows:[{method:"locker",lockerType:"A-BOX",category:"M",
  maxMm:[100,200,300],maxGrams:5000,grossHuf:1600,rotate:true,source:"Test contract only",
  validFrom:"2026-01-01T00:00:00Z",validUntil:"2027-01-01T00:00:00Z"}]};
const fields={lockerType:"A-BOX",category:"M",mm:[300,100,200],grams:5000,printingHuf:18500,leadDays:4,description:"Egyedi doboz, PETG."};
const locker={place_id:"123",operator_id:"FOX123",name:"Teszt automata",address:"Teszt utca 1.",city:"Budapest",postalCode:"1111",type:"A-BOX",country:"HU"};
test("contract prices are deterministic, rotate only if allowed, and missing/overlapping rows fail closed",()=>{
  const table=readCustomFoxpostTariff(config);
  assert.equal(estimateCustomFoxpost(table,fields,start).totalHuf,20100);
  assert.throws(()=>estimateCustomFoxpost(table,{...fields,mm:[301,100,200]},start),/nem fér/);
  assert.throws(()=>estimateCustomFoxpost(table,{...fields,grams:5001},start),/nem fér/);
  assert.throws(()=>estimateCustomFoxpost(table,{...fields,lockerType:"Z-BOX"},start),/nincs érvényes/);
  assert.throws(()=>estimateCustomFoxpost(table,fields,Date.parse("2027-01-01T00:00:00Z")),/nincs érvényes/);
  assert.throws(()=>readCustomFoxpostTariff({...config,rows:[config.rows[0],config.rows[0]]}),/Átfedő/);
  assert.throws(()=>readCustomFoxpostTariff({...config,rows:[{...config.rows[0],validFrom:"2026-02-31T00:00:00Z"}]}),/időpont/);
  assert.throws(()=>estimateCustomFoxpost(readCustomFoxpostTariff({...config,rows:[{...config.rows[0],rotate:false}]}),fields,start),/nem fér/);
});
test("admin offer → private link → acceptance → manual shipment preserves the price and skips payment",async t=>{
  const mongo=await MongoMemoryServer.create();
  t.after(()=>mongo.stop());
  await mongoose.connect(mongo.getUri(),{dbName:"customfoxpost"});
  t.after(()=>mongoose.disconnect());
  const id=String(new mongoose.Types.ObjectId());
  const inquiry={_id:id,customerName:"Teszt Vevő",customerEmail:"test@example.com",status:"new"};
  const Inquiries={findById(idToFind){ return {select:()=>({lean:async()=>idToFind===id?inquiry:null})}; }};
  const env={APP_BASE_URL:"https://shop.example.test",CUSTOM_FOXPOST_QUOTES_ENABLED:"false",
    CUSTOM_FOXPOST_TARIFF_JSON:JSON.stringify(config),CUSTOM_FOXPOST_QUOTE_TERMS_PATH:"/feltetelek",
    CUSTOM_FOXPOST_QUOTE_TERMS_VERSION:"reviewed-1"};
  let time=start, available=true, lookups=0;
  const app=express();
  app.use("/api/custom-foxpost-quotes",createCustomFoxpostQuoteRouter({env,Inquiries,now:()=>time,
    lockerList:async()=>{lookups++;return available?[locker]:[];},
    authorize:(req,res,next)=>{if(req.get("Authorization")!=="Bearer fixture-admin")return res.sendStatus(401);req.user={_id:"admin"};next();},
    isAdmin:(_req,_res,next)=>next(),
  }));
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close();});
  const base="http://127.0.0.1:"+server.address().port+"/api/custom-foxpost-quotes";
  const call=async(path,{method="GET",admin=false,body,cookie,origin="https://shop.example.test"}={})=>{
    const response=await fetch(base+path,{method,headers:{...(admin?{Authorization:"Bearer fixture-admin"}:{}),
      ...(body?{"Content-Type":"application/json"}:{}),...(cookie?{Cookie:cookie}:{}),Origin:origin},
      ...(body?{body:JSON.stringify(body)}:{})});
    return {status:response.status,headers:response.headers,data:await response.json().catch(()=>null)};
  };
  const publish=body=>call("/admin/"+id+"/publish",{method:"POST",admin:true,body});
  const A="/admin/"+id, G="/guest/"+id;
  assert.equal((await call("/admin/config")).status,401);
  assert.equal((await publish({...fields,revision:0,expectedTotalHuf:20100})).status,503);
  env.CUSTOM_FOXPOST_QUOTES_ENABLED="true";
  assert.equal((await call("/admin/config",{admin:true})).data.ready,true);
  const draft=await call(A+"/draft",{method:"PUT",admin:true,body:{revision:0,description:"Első vázlat"}});
  assert.equal(draft.data.quote.status,"draft");
  assert.equal((await publish({...fields,revision:0,expectedTotalHuf:1})).status,409);
  const created=await publish({...fields,revision:0,expectedTotalHuf:20100});
  assert.equal(created.status,201);
  const secret=new URL(created.data.link).hash.slice(1);
  assert.ok(secret);assert.ok(!JSON.stringify(await CustomFoxpostQuote.findById(id).select("+grantHash").lean()).includes(secret));
  assert.ok(!JSON.stringify(created.data.quote).includes("grantHash"));
  assert.equal((await publish({...fields,revision:0,expectedTotalHuf:20100})).status,409);
  assert.equal((await call(G)).status,404);
  assert.equal((await call(G+"/redeem",{method:"POST",body:{token:secret},origin:"https://other.example.test"})).status,403);
  const redeemed=await call(G+"/redeem",{method:"POST",body:{token:secret}});
  assert.equal(redeemed.status,200);assert.match(redeemed.headers.get("set-cookie"),/HttpOnly.*SameSite=Strict/);
  assert.doesNotMatch(JSON.stringify(redeemed.data),/grantHash|test@example.com|adminNotes/);
  const cookie=redeemed.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(G+"/redeem",{method:"POST",body:{token:secret}})).status,404);
  const body={revision:1,totalHuf:20100,termsVersion:"reviewed-1",lockerId:"123",phone:"+36301234567"};
  const accept=data=>call(G+"/accept",{method:"POST",cookie,body:data});
  assert.equal((await accept({...body,totalHuf:100})).status,409);
  available=false;
  assert.equal((await accept(body)).status,409);
  available=true;
  env.CUSTOM_FOXPOST_TARIFF_JSON=JSON.stringify({...config,version:"test-2",rows:[{...config.rows[0],grossHuf:1800}]});
  const concurrent=await Promise.all([accept(body),accept(body)]);
  assert.deepEqual(concurrent.map(r=>r.status),[200,200]);
  assert.equal(concurrent[0].data.acceptedAt,concurrent[1].data.acceptedAt);
  assert.equal(concurrent[0].data.totalHuf,20100);
  const lookupAfterAccept=lookups;
  assert.equal((await accept(body)).status,200);
  assert.equal(lookups,lookupAfterAccept);
  assert.equal((await accept({...body,phone:"+36307654321"})).status,409);
  const adminShipment=(shipment)=>call(A+"/shipment",{method:"POST",admin:true,body:shipment});
  assert.equal((await adminShipment({version:0,status:"handed_over",tracking:"TEST-123"})).status,409);
  assert.equal((await adminShipment({version:0,status:"label_created",tracking:"TEST-123"})).status,409);
  const production=body=>call(A+"/production",{method:"POST",admin:true,body});
  assert.equal((await production({version:0,status:"in_production"})).status,200);
  assert.equal((await production({version:1,status:"ready"})).status,200);
  available=false;
  assert.equal((await adminShipment({version:2,status:"label_created",tracking:"TEST-123"})).status,409);
  available=true;
  assert.equal((await adminShipment({version:2,status:"label_created",tracking:"TEST-123"})).status,200);
  assert.equal((await adminShipment({version:3,status:"handed_over"})).status,200);
  const saved=(await call(G,{cookie})).data;
  assert.deepEqual(saved.shipment,{status:"handed_over",tracking:"TEST-123"});
  assert.equal(saved.totalHuf,20100);
  assert.ok(!Object.hasOwn(saved,"paid"));
  assert.equal(await CustomFoxpostQuote.countDocuments(),1);
  time+=3600001;assert.equal((await call(G,{cookie})).status,404);
});
