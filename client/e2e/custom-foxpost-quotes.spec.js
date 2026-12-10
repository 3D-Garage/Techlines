import { test, expect } from "@playwright/test";

const id="507f1f77bcf86cd799439011";
const root="/api/custom-foxpost-quotes";
const offer={id,revision:1,status:"offered",description:"Egyedi doboz, PETG.",leadDays:4,expiresAt:"2099-12-01T10:00:00Z",
  termsVersion:"test-1",termsUrl:"/feltetelek",printingHuf:18500,shippingHuf:1600,totalHuf:20100,currency:"HUF",lockerType:"A-BOX",category:"M"};
const point={place_id:"123",operator_id:"FOX123",name:"Teszt automata",address:"Teszt utca 1.",city:"Budapest",postalCode:"1111",type:"A-BOX",country:"HU"};
const link_token="a".repeat(43);

test("admin estimate and guest acceptance use the quoted shipping price and native FOXPOST picker",async({page,baseURL})=>{
  const payCalls=[], requests=[];
  await page.addInitScript(()=>localStorage.setItem("userInfo",JSON.stringify({
    _id:"507f1f77bcf86cd799439013", name:"Teszt Admin", email:"admin@example.com", token:"fixture-admin",isAdmin:true
  })));
  await page.route("https://cdn.foxpost.hu/apt-finder/v1/app/**",route=>route.fulfill({contentType:"text/html; charset=utf-8",
    body:`<button onclick='parent.postMessage({place_id:"123"},"*")'>Teszt pont kiválasztása</button>`}));
  await page.route("**/api/**",async route=>{
    const request=route.request(), path=new URL(request.url()).pathname;
    const body=request.postData() ? request.postDataJSON() : undefined;
    if(path.startsWith("/api/paypal"))payCalls.push(path);
    requests.push({path,body});
    let data;
    if(path==="/api/custom-orders/"+id) data={_id:id,status:"new",customerName:"Teszt vevő",customerEmail:"test@example.com",customerPhone:"+36301234567"};
    else if(path===root+"/admin/config") data={enabled:true,ready:true,options:[{lockerType:"A-BOX",category:"M",maxMm:[100,200,300],maxGrams:5000,grossHuf:1600}]};
    else if(path===root+"/admin/"+id) data={quote:null};
    else if(path===root+"/admin/estimate") data={...offer,tariffVersion:"test"};
    else if(path===root+"/admin/"+id+"/publish") data={quote:{status:"offered",revision:1,offer:{price:offer,expiresAt:offer.expiresAt}},
      link:baseURL+"/custom-quote/"+id+"#"+link_token};
    else if(path===root+"/guest/"+id+"/redeem") data=offer;
    else if(path==="/api/shipping/foxpost/lockers") data={lockers:[point]};
    else if(path===root+"/guest/"+id+"/accept") data={...offer,status:"accepted",productionStatus:"accepted",locker:point,shipment:{status:"pending"}};
    else return route.fulfill({status:404,json:{message:"Fixture not found"}});
    return route.fulfill({json:data});
  });
  await page.goto("/admin/custom-orders/"+id);
  await page.getByLabel("Ajánlat műszaki tartalma").fill(offer.description);
  await page.getByLabel("Automatatípus").selectOption("A-BOX");
  await page.getByLabel("Méretkategória").selectOption("M");
  for(const [label,value] of [["Doboz hossza (mm)","100"],["Doboz szélessége (mm)","200"],["Doboz magassága (mm)","300"],
    ["Becsomagolt tömeg (g)","5000"],["Nyomtatás bruttó ára (Ft)","18500"],["Gyártási idő (nap)","4"]]) await page.getByLabel(label).fill(value);
  await expect(page.getByRole("button",{name:"Ajánlat és ügyféllink létrehozása"})).toBeDisabled();
  await page.getByRole("button",{name:"Ár kiszámítása"}).click();
  await expect(page.getByText(/Díjtábla: test/)).toContainText(/20\s100/);
  await page.getByRole("button",{name:"Ajánlat és ügyféllink létrehozása"}).click();
  const linkField=page.getByLabel("Egyszer használható link (te küldöd el az ügyfélnek)");
  await expect(linkField).toHaveValue(new RegExp("#"+link_token+"$"));
  const link=await linkField.inputValue();
  const publish=requests.find(r=>r.path===root+"/admin/"+id+"/publish").body;
  expect(publish.expectedTotalHuf).toBe(20100);
  expect(publish).not.toHaveProperty("shippingHuf");
  await page.goto(link);
  await expect(page.getByText(/Fizetendő összesen/)).toContainText(/20\s100/);
  expect(new URL(page.url()).hash).toBe("");
  await expect(page.getByRole("button",{name:"Fizetési kötelezettséggel járó megrendelés"})).toBeDisabled();
  await page.getByRole("button",{name:"FOXPOST automata kiválasztása"}).click();
  await page.frameLocator('iframe[title="FOXPOST térképes és listás automataválasztó"]').getByRole("button",{name:"Teszt pont kiválasztása"}).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const phone=page.getByLabel("Címzett mobilszáma");
  await phone.fill("+36301234567");
  await expect(phone).toHaveValue("+36301234567");
  await page.getByText("Elolvastam és elfogadom a feltételeket.").click();
  await page.getByRole("button",{name:"Fizetési kötelezettséggel járó megrendelés"}).click();
  await expect(page.getByText(/Az ajánlatot elfogadtad/)).toBeVisible();
  expect(requests.find(r=>r.path===root+"/guest/"+id+"/accept").body).toMatchObject({totalHuf:20100,lockerId:"123",revision:1});
  expect(payCalls).toEqual([]);
});
