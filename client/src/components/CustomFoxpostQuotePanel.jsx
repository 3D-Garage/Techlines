import { Alert, Box, Button, FormControl, FormLabel, Heading, Input, Select, SimpleGrid, Stack, Text, Textarea } from "@chakra-ui/react";
import axios from "axios";
import { useEffect, useState } from "react";
import { customOrderError } from "../utils/customOrders";

const empty = { description:"", lockerType:"", category:"", length:"", width:"", height:"", grams:"", printingHuf:"", leadDays:"" };
const states = {draft:"Piszkozat",offered:"Kiküldhető",accepted:"Elfogadva",withdrawn:"Visszavonva",
  pending:"Feladásra vár",hold:"Várakozik",label_created:"Címke rögzítve",handed_over:"Feladva",
  in_transit:"Szállítás alatt",delivered:"Kézbesítve",returning:"Visszaúton",returned:"Visszaérkezett",cancelled:"Megszakítva"};
const transitions = {pending:["label_created","hold"],hold:["pending","label_created","cancelled"],label_created:["handed_over","hold"],
  handed_over:["in_transit","delivered","returning"],in_transit:["delivered","returning"],returning:["returned"]};
const ft = (amount) => new Intl.NumberFormat("hu-HU",{style:"currency",currency:"HUF",maximumFractionDigits:0}).format(amount);
const endpoint="/api/custom-foxpost-quotes/admin";

export default function CustomFoxpostQuotePanel({id,token}) {
  const [config,setConfig]=useState(null), [quote,setQuote]=useState(null), [draft,setDraft]=useState(empty);
  const [price,setPrice]=useState(null), [link,setLink]=useState(""), [error,setError]=useState(""), [busy,setBusy]=useState(false);
  const [production,setProduction]=useState("");
  const [shipment,setShipment]=useState(""), [tracking,setTracking]=useState(""), [voided,setVoided]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    const options={headers:{Authorization:`Bearer ${token}`},signal:controller.signal};
    Promise.all([axios.get(endpoint+"/config",options),axios.get(endpoint+"/"+id,options)]).then(([settings,current])=>{
      if(controller.signal.aborted) return;
      setConfig(settings.data); setQuote(current.data.quote);
      const q=current.data.quote;
      if(q?.draft) setDraft({...empty,...q.draft});
      else if(q?.offer && q.status!=="accepted") {
        const {price:p,leadDays,description}=q.offer;
        setDraft({description,lockerType:p.lockerType,category:p.category,length:String(p.mm[0]),width:String(p.mm[1]),height:String(p.mm[2]),grams:String(p.grams),printingHuf:String(p.printingHuf),leadDays:String(leadDays)});
      }
      setTracking(q?.shipment?.tracking ?? "");
    }).catch(e=>{if(!controller.signal.aborted) setError(customOrderError(e,"Nem töltődtek be az ajánlatadatok."));});
    return ()=>controller.abort();
  },[id,token]);
  const change=(name,value)=>{setDraft(current=>({...current,[name]:value,...(name==="lockerType"?{category:""}:{})}));setPrice(null);};
  const action=async(method,path,body)=>{
    if(busy) return;
    setError(""); setBusy(true);
    try {
      const {data}=await axios[method](endpoint+path,body,{headers:{Authorization:`Bearer ${token}`}});
      if(Object.hasOwn(data,"quote")) setQuote(data.quote);
      if(data.link) setLink(data.link);
      if(path==="/estimate") setPrice(data);
      if(path.endsWith("/withdraw")) setLink("");
      if(path.endsWith("/production")) setProduction("");
      if(path.endsWith("/shipment")) {setShipment("");setVoided(false);setTracking(data.quote.shipment?.tracking ?? "");}
    } catch(e) {setError(customOrderError(e,"A művelet nem sikerült."));if(path==="/estimate"||path.endsWith("/publish"))setPrice(null);}
    finally {setBusy(false);}
  };
  if(!config && !error) return null;
  const revision=quote?.revision??0;
  const input={description:draft.description,lockerType:draft.lockerType,category:draft.category,
    mm:[draft.length,draft.width,draft.height].map(Number),grams:Number(draft.grams),
    printingHuf:Number(draft.printingHuf),leadDays:Number(draft.leadDays)};
  const accept=quote?.acceptance, ship=quote?.shipment?.status??"pending";
  const progress=quote?.productionStatus;
  const productionLabels={accepted:"Gyártásra vár",in_production:"Gyártás alatt",ready:"Feladásra kész",cancelled:"Megszakítva"};
  const productionChoices=[...(progress==="accepted"?["in_production"]:progress==="in_production"?["ready"]:[]),
    ...(["pending","hold","cancelled"].includes(ship)&&progress!=="cancelled"?["cancelled"]:[])];
  return <Stack borderWidth="1px" rounded="md" p="4" spacing="3">
    <Heading size="md">Egyedi FOXPOST-ajánlat</Heading>
    {error && <Alert status="error">{error}</Alert>}
    {!config?.ready && <Text>Nincs aktív ajánlati díjtábla és tájékoztató. Új ajánlat nem tehető közzé.</Text>}
    {quote && <Text>{states[quote.status]} · {quote.revision}. verzió</Text>}
    {quote?.offer && <Text>Utolsó ajánlat: {ft(quote.offer.price.totalHuf)} · érvényes: {new Date(quote.offer.expiresAt).toLocaleString("hu-HU")}</Text>}
    {config?.enabled && !accept && <Stack spacing="3">
      <FormControl><FormLabel>Ajánlat műszaki tartalma</FormLabel><Textarea maxLength="4000" value={draft.description} onChange={e=>change("description",e.target.value)}/></FormControl>
      <SimpleGrid columns={{base:1,md:2}} spacing="3">
        <FormControl><FormLabel>Automatatípus</FormLabel><Select placeholder="Válassz típust" value={draft.lockerType} onChange={e=>change("lockerType",e.target.value)}>
          {[...new Set(config.options.map(o=>o.lockerType))].map(type=><option key={type}>{type}</option>)}
        </Select></FormControl>
        <FormControl><FormLabel>Méretkategória</FormLabel><Select placeholder="Válassz kategóriát" value={draft.category} onChange={e=>change("category",e.target.value)}>
          {config.options.filter(o=>o.lockerType===draft.lockerType).map(o=><option value={o.category} key={o.category}>{o.category} · {o.maxMm.join(" × ")} mm · {o.maxGrams} g</option>)}
        </Select></FormControl>
        {Object.entries({length:"Doboz hossza (mm)",width:"Doboz szélessége (mm)",height:"Doboz magassága (mm)",grams:"Becsomagolt tömeg (g)",printingHuf:"Nyomtatás bruttó ára (Ft)",leadDays:"Gyártási idő (nap)"}).map(([field,label])=><FormControl key={field}>
          <FormLabel>{label}</FormLabel><Input type="number" step="1" min="1" value={draft[field]} onChange={e=>change(field,e.target.value)}/>
        </FormControl>)}
      </SimpleGrid>
      {price && <Text>Nyomtatás: {ft(price.printingHuf)} · Szállítás: {ft(price.shippingHuf)} · Összesen: <strong>{ft(price.totalHuf)}</strong> · Díjtábla: {price.tariffVersion}</Text>}
      <Stack direction={{base:"column",md:"row"}}>
        <Button isDisabled={busy} onClick={()=>action("put","/"+id+"/draft",{...draft,revision})}>Piszkozat mentése</Button>
        <Button isDisabled={busy||!config.ready} onClick={()=>action("post","/estimate",input)}>Ár kiszámítása</Button>
        <Button colorScheme="purple" isDisabled={busy||!price||!draft.description.trim()||Number(draft.leadDays)<1}
          onClick={()=>action("post","/"+id+"/publish",{...input,revision,expectedTotalHuf:price.totalHuf})}>Ajánlat és ügyféllink létrehozása</Button>
      </Stack>
    </Stack>}
    {["offered","accepted"].includes(quote?.status) && <Stack direction={{base:"column",md:"row"}}>
      <Button isDisabled={busy} onClick={()=>action("post","/"+id+"/link",{})}>Új ügyféllink</Button>
      {quote.status==="offered" && <Button isDisabled={busy} variant="outline" onClick={()=>action("post","/"+id+"/withdraw",{revision})}>Ajánlat visszavonása</Button>}
    </Stack>}
    {link && <FormControl><FormLabel>Egyszer használható link (te küldöd el az ügyfélnek)</FormLabel><Input value={link} readOnly onFocus={e=>e.target.select()}/></FormControl>}
    {accept && <Box>
      <Heading size="sm">Gyártás és kézi FOXPOST-feladás</Heading>
      <Text>Gyártás: {productionLabels[progress]}</Text>
      {!!productionChoices.length && <Stack direction={{base:"column",md:"row"}} my="2">
        <FormControl><FormLabel>Következő gyártási állapot</FormLabel><Select placeholder="Válassz állapotot" value={production} onChange={e=>setProduction(e.target.value)}>
          {productionChoices.map(status=><option key={status} value={status}>{productionLabels[status]}</option>)}
        </Select></FormControl>
        <Button isDisabled={busy||!production} onClick={()=>action("post","/"+id+"/production",{status:production,version:quote.shipmentVersion})}>Gyártási állapot mentése</Button>
      </Stack>}
      <Text>{quote.offer.customerName} · {quote.offer.customerEmail} · {accept.phone}</Text>
      <Text>{accept.locker.name} · {accept.locker.address} · Célautomata-kód: <strong>{accept.locker.operator_id}</strong></Text>
      <Text>Elfogadott összeg: <strong>{ft(accept.price.totalHuf)}</strong>. Az utánvétet csak a FOXPOST felületén állítsd be.</Text>
      <Text>Állapot: {states[ship]} {quote.shipment?.tracking ? "· "+quote.shipment.tracking : ""}</Text>
      <FormControl><FormLabel>Következő feladási állapot</FormLabel><Select placeholder="Válassz állapotot" value={shipment} onChange={e=>setShipment(e.target.value)}>
        {(transitions[ship] ?? []).filter(status=>!["label_created","handed_over"].includes(status)||progress==="ready").map(status=><option key={status} value={status}>{states[status]}</option>)}
      </Select></FormControl>
      {shipment==="label_created" && <FormControl><FormLabel>Csomagazonosító</FormLabel><Input value={tracking} onChange={e=>setTracking(e.target.value)} />
        {ship==="hold" && quote.shipment?.tracking && <label><input type="checkbox" checked={voided} onChange={e=>setVoided(e.target.checked)}/> A korábbi címkét érvénytelenítettem</label>}
      </FormControl>}
      <Button mt="2" isDisabled={busy||!shipment} onClick={()=>action("post","/"+id+"/shipment",{status:shipment,tracking,version:quote.shipmentVersion,previousLabelVoided:voided})}>Feladási állapot mentése</Button>
    </Box>}
  </Stack>;
}
