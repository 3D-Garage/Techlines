import express from "express";
import asyncHandler from "express-async-handler";
import { createHash, randomBytes } from "node:crypto";
import CustomFoxpostQuote from "../models/CustomFoxpostQuote.js";
import CustomOrder from "../models/CustomOrder.js";
import protectRoute, { admin } from "../middleware/autMiddleware.js";
import rateLimit from "../middleware/rateLimit.js";
import { createFoxpostDirectory, normalizeRecipientPhone } from "../services/foxpostService.js";
import { availableCustomTariffs, CustomQuoteError, estimateCustomFoxpost, readCustomFoxpostTariff, whole } from "../services/customFoxpostPricing.js";

const DAY = 86400000;
const HOUR = 3600000;
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const lockerPattern = /^\d{1,20}$/;
const guestDirectory = createFoxpostDirectory({cacheTtlMs:5 * 60 * 1000});
const pick = (raw, fields) => Object.fromEntries(fields.map(f=>[f, raw[f]]));
const hash = (key) => createHash("sha256").update(key).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const fail = (status, message) => { throw new CustomQuoteError(status, message); };
const text = (value, max) => {
  if (typeof value !== "string" || !value.trim() || value.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) fail(400, "Érvénytelen vagy hiányos szöveges mező.");
  return value.trim();
};
const money = ["currency","printingHuf","shippingHuf","totalHuf","category","lockerType"];
const adminView = (q) => q ? pick(q,["_id","revision","status","offer","draft","history","acceptance","shipment","productionStatus","shipmentVersion","events"]) : null;
const customerView = (q) => ({
  id:String(q._id), revision:q.revision, status:q.status,
  ...pick(q.offer,["description","leadDays","expiresAt","termsVersion","termsUrl"]), ...pick(q.offer.price,money),
  ...(q.acceptance ? {acceptedAt:q.acceptance.at,productionStatus:q.productionStatus, locker:pick(q.acceptance.locker,["name","address"]),
    shipment:q.shipment ? pick(q.shipment,["status","tracking"]) : {status:"pending"}} : {}),
});
function trackingState(previous, next) {
  return ({pending:["label_created","hold"], hold:["pending","label_created","cancelled"],
    label_created:["handed_over","hold"], handed_over:["in_transit","delivered","returning"],
    in_transit:["delivered","returning"], returning:["returned"]}[previous] ?? []).includes(next);
}

export function createCustomFoxpostQuoteRouter({
  Quotes=CustomFoxpostQuote, Inquiries=CustomOrder, env=process.env, now=Date.now,
  lockerList=()=>guestDirectory.getLockers(), authorize=protectRoute, isAdmin=admin,
}={}) {
  const router = express.Router();
  const enabled = () => env.CUSTOM_FOXPOST_QUOTES_ENABLED === "true";
  const guard = () => { if (!enabled()) fail(503, "Az egyedi FOXPOST ajánlatok ki vannak kapcsolva."); };
  const cookie = (id) => ({
    httpOnly:true, secure:env.NODE_ENV==="production", sameSite:"strict", path:"/api/custom-foxpost-quotes/guest/"+id, maxAge:HOUR,
  });
  const site = () => {
    try {
      const url = new URL(env.APP_BASE_URL);
      if (url.protocol === "https:" && !url.username && !url.password) return url.origin;
      if (env.NODE_ENV!=="production" && url.protocol==="http:" && ["localhost","127.0.0.1"].includes(url.hostname) && !url.username && !url.password) return url.origin;
    } catch { /* fail closed */ }
    fail(503,"Az ajánlatok HTTPS alapcíme nincs beállítva.");
  };
  const terms = () => {
    try {
      const origin=site(), path=env.CUSTOM_FOXPOST_QUOTE_TERMS_PATH;
      if (typeof path!=="string" || !path.startsWith("/") || path.startsWith("//")) fail(503,"Nincs jóváhagyott tájékoztató.");
      const url=new URL(path,origin);
      const version=env.CUSTOM_FOXPOST_QUOTE_TERMS_VERSION;
      if (url.origin===origin && url.pathname!=="/" && typeof version==="string" && /^[A-Za-z0-9_.-]{1,48}$/.test(version)) {
        return {termsUrl:url.pathname+url.search, termsVersion:version};
      }
    } catch { /* fail closed */ }
    fail(503,"Nincs jóváhagyott ajánlati tájékoztató beállítva.");
  };
  const tariff = () => {
    try { return readCustomFoxpostTariff(env.CUSTOM_FOXPOST_TARIFF_JSON); }
    catch { fail(503,"Nincs jóváhagyott vagy érvényes FOXPOST díjtábla."); }
  };
  async function resolveLocker(id,type) {
    if (typeof id!=="string" || !lockerPattern.test(id)) fail(400,"Válassz FOXPOST automatát.");
    const found=(await lockerList()).find(l=>l.place_id===id && l.type===type && l.country==="HU");
    if (!found) fail(409,"Az automata nem elérhető ehhez a csomaghoz. Válassz másikat.");
    return pick(found,["place_id","operator_id","type","name","address","city","postalCode","country"]);
  }
  const nowDate=()=>new Date(now());
  const expires=()=>new Date(now()+7*DAY);
  const grant=(until)=>({secret:token(), until});
  function newLink(id,secret) { return site()+"/custom-quote/"+id+"#"+secret; }
  const route=fn=>asyncHandler(fn);
  router.use((_req,res,next)=>{res.set({"Cache-Control":"no-store", "Referrer-Policy":"no-referrer"});next();});
  router.use(express.json({limit:"32kb"}));
  router.param("id", (req,_res,next,id)=> /^[a-f0-9]{24}$/i.test(id) ? next():next(new CustomQuoteError(404,"Nem található.")));
  router.use("/admin",authorize,isAdmin);

  router.get("/admin/config",route(async (_req,res)=>{
    let options=[], ready=false;
    if (enabled()) {
      try { terms(); options=availableCustomTariffs(tariff(),now()).map(r=>pick(r,["category","lockerType","maxMm","maxGrams","grossHuf"])); ready=options.length>0; }
      catch (error) {if (!(error instanceof CustomQuoteError)) throw error;}
    }
    res.json({enabled:enabled(),ready,options});
  }));
  router.post("/admin/estimate",route(async (req,res)=>{
    guard(); res.json(estimateCustomFoxpost(tariff(),req.body,now()));
  }));
  router.get("/admin/:id",route(async (req,res)=>res.json({quote:adminView(await Quotes.findById(req.params.id).lean())})));
  router.put("/admin/:id/draft",route(async (req,res)=>{
    guard();
    const inquiry=await Inquiries.findById(req.params.id).select("status").lean();
    if (!inquiry || inquiry.status==="rejected") fail(404,"Az érdeklődés nem elérhető.");
    const {revision,...values}=req.body ?? {};
    if (!whole(revision,0,100)) fail(400,"Érvénytelen ajánlatverzió.");
    const draft={};
    for (const name of ["description","lockerType","category","length","width","height","grams","printingHuf","leadDays"]) {
      if (values[name]===undefined) continue;
      if (typeof values[name]!=="string" || values[name].length>(name==="description"?4000:48)) fail(400,"Érvénytelen piszkozatmező.");
      draft[name]=values[name];
    }
    const current=await Quotes.findById(req.params.id).lean();
    let result;
    if (!current && revision===0) {
      try { result=(await Quotes.create({_id:inquiry._id,revision:0,status:"draft",draft})).toObject(); }
      catch(error) {if (error.code===11000) fail(409,"Közben másik ajánlat jött létre."); throw error;}
    } else {
      result=await Quotes.findOneAndUpdate({_id:inquiry._id,revision,status:{$in:["draft","offered","withdrawn"]}},{$set:{draft}},{new:true,lean:true});
    }
    if (!result) fail(409,"Közben változott az ajánlat.");
    res.json({quote:adminView(result)});
  }));
  router.post("/admin/:id/publish",route(async (req,res)=>{
    guard();
    const policy=terms(), {revision, expectedTotalHuf, leadDays, description}=req.body ?? {};
    if (!whole(revision,0,100) || !whole(leadDays,1,365)) fail(400,"Érvénytelen ajánlatverzió vagy vállalási idő.");
    const details=text(description,4000);
    const price=estimateCustomFoxpost(tariff(),req.body,now());
    if (price.totalHuf!==expectedTotalHuf) fail(409,"Változott a díj. Számold újra és ellenőrizd az összeget.");
    const inquiry=await Inquiries.findById(req.params.id).select("customerName customerEmail status").lean();
    if (!inquiry || inquiry.status==="rejected") fail(404,"Az érdeklődés nem elérhető.");
    const current=await Quotes.findById(req.params.id).lean();
    if ((current?.revision ?? 0)!==revision || current?.status==="accepted" || revision>=100) fail(409,"Az ajánlat közben változott vagy már elfogadták.");
    const offer={description:details,leadDays,price,expiresAt:expires(),publishedAt:nowDate(),by:String(req.user._id),
      customerName:inquiry.customerName,customerEmail:inquiry.customerEmail,...policy};
    const access=grant(offer.expiresAt), fields={offer,revision:revision+1,status:"offered",grantHash:hash(access.secret),grantUntil:access.until};
    let saved;
    if (!current) {
      try { saved=(await Quotes.create({_id:inquiry._id,...fields})).toObject(); }
      catch(error) {if (error.code===11000) fail(409,"Közben másik ajánlat jött létre."); throw error;}
    } else {
      saved=await Quotes.findOneAndUpdate({_id:inquiry._id,revision,status:{$in:["draft","offered","withdrawn"]}},
        {$set:fields,...(current.offer ? {$push:{history:{revision,status:current.status==="withdrawn"?"withdrawn":"superseded",offer:current.offer}}} : {}),$unset:{sessionHash:1,sessionUntil:1,draft:1}},
        {new:true,lean:true});
    }
    if (!saved) fail(409,"Közben változott az ajánlat.");
    res.status(201).json({quote:adminView(saved),link:newLink(req.params.id,access.secret)});
  }));
  router.post("/admin/:id/withdraw",route(async (req,res)=>{
    if (!whole(req.body?.revision,1,100)) fail(400,"Érvénytelen verzió.");
    const q=await Quotes.findOneAndUpdate({_id:req.params.id,revision:req.body.revision,status:"offered"},{
      $set:{status:"withdrawn"},$unset:{grantHash:1,grantUntil:1,sessionHash:1,sessionUntil:1},
    },{new:true,lean:true});
    if (!q) fail(409,"Az ajánlat nem vonható vissza.");
    res.json({quote:adminView(q)});
  }));
  router.post("/admin/:id/link",route(async (req,res)=>{
    const q=await Quotes.findById(req.params.id).lean();
    if (!q || !["offered","accepted"].includes(q.status) || (q.status==="offered" && !(q.offer.expiresAt>nowDate()))) fail(409,"Nem adható ki új link ehhez az ajánlathoz.");
    const access=grant(q.status==="accepted"?expires():q.offer.expiresAt), link=newLink(req.params.id,access.secret);
    const updated=await Quotes.updateOne({_id:q._id,revision:q.revision,status:q.status},{$set:{grantHash:hash(access.secret),grantUntil:access.until},
      $unset:{sessionHash:1,sessionUntil:1}});
    if (!updated.matchedCount) fail(409,"Közben változott az ajánlat.");
    res.json({link});
  }));
  router.post("/admin/:id/production",route(async(req,res)=>{
    const q=await Quotes.findById(req.params.id).lean();
    const {status,version}=req.body ?? {};
    const allowed={accepted:["in_production","cancelled"],in_production:["ready","cancelled"],ready:["cancelled"]};
    const ship=q?.shipment?.status ?? "pending";
    if (!q || q.status!=="accepted" || q.shipmentVersion!==version ||
        !allowed[q.productionStatus]?.includes(status) || (status==="cancelled" && !["pending","hold","cancelled"].includes(ship))) {
      fail(409,"A gyártási állapot nem módosítható. Feladás után a szállítási állapotot kezeld.");
    }
    const result=await Quotes.findOneAndUpdate({_id:q._id,revision:q.revision,status:"accepted",shipmentVersion:version},{
      $set:{productionStatus:status},$inc:{shipmentVersion:1},$push:{events:{productionStatus:status,at:nowDate(),actor:String(req.user._id)}},
    },{new:true,lean:true});
    if (!result) fail(409,"A gyártási állapot közben változott.");
    res.json({quote:adminView(result)});
  }));
  router.post("/admin/:id/shipment",route(async(req,res)=>{
    const q=await Quotes.findById(req.params.id).lean();
    const {status,version}=req.body ?? {};
    const previous=q?.shipment?.status ?? "pending";
    if (!q || q.status!=="accepted" || q.shipmentVersion!==version || !trackingState(previous,status)) fail(409,"A feladás állapota közben változott, vagy az átmenet nem engedélyezett.");
    let tracking=q.shipment?.tracking;
    if (status==="label_created" || status==="handed_over") {
      if (q.productionStatus!=="ready") fail(409,"A feladáshoz a gyártást készre kell jelölni.");
      const shipmentTrace=String((status==="label_created" ? req.body.tracking : tracking) ?? "");
      if (!/^[A-Za-z0-9-]{5,60}$/.test(shipmentTrace)) fail(400,"Adj meg érvényes FOXPOST csomagazonosítót.");
      if (status==="label_created" && previous==="hold" && tracking && shipmentTrace!==tracking && req.body.previousLabelVoided!==true) {
        fail(409,"A régi címke érvénytelenítését erősítsd meg új címke rögzítése előtt.");
      }
      tracking=shipmentTrace;
      await resolveLocker(q.acceptance.locker.place_id,q.offer.price.lockerType);
    }
    const at=nowDate(), actor=String(req.user._id);
    const result=await Quotes.findOneAndUpdate({_id:q._id,revision:q.revision,status:"accepted",shipmentVersion:version},{
      $set:{shipment:{status,tracking,at}},$inc:{shipmentVersion:1},$push:{events:{status,tracking,at,actor}},
    },{new:true,lean:true});
    if (!result) fail(409,"A feladás állapota közben változott.");
    res.json({quote:adminView(result)});
  }));

  const guestLimiter=rateLimit({windowMs:15*60*1000,max:120});
  const redeemLimiter=rateLimit({windowMs:15*60*1000,max:20});
  router.use("/guest",guestLimiter,(req,_res,next)=>{
    if (req.method==="POST" && req.get("Origin")!==site()) return next(new CustomQuoteError(403,"A kérés eredete nem engedélyezett."));
    next();
  });
  const setSession=(res,id,secret)=>res.cookie("techlines_quote",secret,cookie(id));
  function sessionKey(req) {
    const pieces=(req.get("Cookie")??"").split(";").map(s=>s.trim()).filter(s=>s.startsWith("techlines_quote="));
    const key=pieces.length===1 ? pieces[0].slice("techlines_quote=".length) : "";
    if (!keyPattern.test(key)) fail(404,"Az ajánlat nem érhető el. Nyisd meg az érvényes linket.");
    return hash(key);
  }
  const authGuest=async(req)=>{
    const key=sessionKey(req);
    const q=await Quotes.findOne({_id:req.params.id,sessionHash:key,sessionUntil:{$gt:nowDate()},status:{$in:["offered","accepted"]}}).lean();
    if (!q) fail(404,"Az ajánlat nem érhető el. Nyisd meg az érvényes linket.");
    if (q.status==="offered" && q.offer.expiresAt<=nowDate()) fail(410,"Az ajánlat lejárt.");
    return [q,key];
  };
  router.post("/guest/:id/redeem",redeemLimiter,route(async(req,res)=>{
    const supplied=req.body?.token;
    if (typeof supplied!=="string" || !keyPattern.test(supplied)) fail(404,"Az ajánlat nem érhető el.");
    const secret=token(), date=nowDate();
    const q=await Quotes.findOneAndUpdate({_id:req.params.id,grantHash:hash(supplied),grantUntil:{$gt:date},
      $or:[{status:"accepted"},{status:"offered","offer.expiresAt":{$gt:date}}]},
    {$set:{sessionHash:hash(secret),sessionUntil:new Date(+date+HOUR)},$unset:{grantHash:1,grantUntil:1}},
    {new:true,lean:true});
    if (!q) fail(404,"Az ajánlat linkje lejárt vagy már felhasználták.");
    setSession(res,req.params.id,secret);res.json(customerView(q));
  }));
  router.get("/guest/:id",route(async(req,res)=>{const [q]=await authGuest(req);res.json(customerView(q));}));
  router.post("/guest/:id/accept",route(async(req,res)=>{
    const [q,key]=await authGuest(req);
    const {revision,totalHuf,lockerId,phone,termsVersion}=req.body ?? {};
    if (q.revision!==revision || q.offer.price.totalHuf!==totalHuf || q.offer.termsVersion!==termsVersion) fail(409,"Az ajánlat adatai megváltoztak. Ellenőrizd az aktuális változatot.");
    const normalized=normalizeRecipientPhone(phone);
    const replay=existing=>{
      if (existing.acceptance.phone!==normalized || existing.acceptance.locker.place_id!==lockerId) fail(409,"Ezt az ajánlatot más szállítási adatokkal már elfogadták.");
      return res.json(customerView(existing));
    };
    if (q.status==="accepted") return replay(q);
    guard();
    const locker=await resolveLocker(lockerId,q.offer.price.lockerType);
    const at=nowDate();
    const saved=await Quotes.findOneAndUpdate({_id:q._id,revision,status:"offered",sessionHash:key,sessionUntil:{$gt:at},"offer.expiresAt":{$gt:at}},{
      $set:{status:"accepted",productionStatus:"accepted",acceptance:{at,revision,price:q.offer.price,termsVersion,phone:normalized,locker}},
    },{new:true,lean:true});
    if (saved) return res.json(customerView(saved));
    const concurrent=await Quotes.findOne({_id:q._id,revision,status:"accepted",sessionHash:key,sessionUntil:{$gt:nowDate()}}).lean();
    if (concurrent) return replay(concurrent);
    fail(409,"Az ajánlat közben megváltozott vagy lejárt.");
  }));
  router.use((error,_req,res,next)=>{
    if(res.headersSent) return next(error);
    const code=Number(error.statusCode || error.status);
    const safe=error instanceof CustomQuoteError || error.type?.startsWith("entity.") || [400,401,403,503].includes(code);
    if (safe && code>=400 && code<=599) return res.status(code).json({message:error.type?.startsWith("entity.")?"Érvénytelen kérés.":error.message});
    if (res.statusCode===401 || res.statusCode===403) return res.status(res.statusCode).json({message:"A művelethez adminisztrátori jogosultság szükséges."});
    return res.status(500).json({message:"A művelet nem sikerült."});
  });
  return router;
}

export default createCustomFoxpostQuoteRouter();
