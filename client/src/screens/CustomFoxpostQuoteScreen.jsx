import { Alert, Box, Button, Checkbox, FormControl, FormLabel, Heading, Input, Stack, Text } from "@chakra-ui/react";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import FoxpostLockerPicker from "../components/FoxpostLockerPicker";
import { customOrderError } from "../utils/customOrders";

const huf=value=>new Intl.NumberFormat("hu-HU",{style:"currency",currency:"HUF",maximumFractionDigits:0}).format(value);
const productionStatuses={accepted:"Gyártásra vár",in_production:"Gyártás alatt",ready:"Feladásra kész",cancelled:"Megszakítva"};
const shipmentStatuses={pending:"Feladásra vár", hold:"Feladás egyeztetése folyamatban", label_created:"Címke elkészült",
  handed_over:"Feladva",in_transit:"Szállítás alatt",delivered:"Kézbesítve",returning:"Visszaúton",
  returned:"Visszaérkezett",cancelled:"Megszakítva"};

export default function CustomFoxpostQuoteScreen() {
  const {id}=useParams(), endpoint="/api/custom-foxpost-quotes/guest/"+encodeURIComponent(id);
  const request=useRef(null), sending=useRef(false);
  const [quote,setQuote]=useState(null), [error,setError]=useState(""), [loading,setLoading]=useState(true), [busy,setBusy]=useState(false);
  const [open,setOpen]=useState(false),[lockers,setLockers]=useState([]),[locker,setLocker]=useState(null);
  const [phone,setPhone]=useState(""),[agreed,setAgreed]=useState(false);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setQuote(null);setLocker(null);setAgreed(false);setPhone("");
    if(request.current?.id!==id) {
      const fragment=window.location.hash.slice(1);
      if(fragment) window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
      request.current={id,promise:fragment ? axios.post(endpoint+"/redeem",{token:fragment}) : axios.get(endpoint)};
    }
    request.current.promise.then(({data})=>{if(active)setQuote(data);})
      .catch(e=>{if(active)setError(customOrderError(e,"Nem nyitható meg az ajánlat."));})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[endpoint,id]);
  async function pickLocker() {
    setError("");setBusy(true);
    try {
      const {data}=await axios.get("/api/shipping/foxpost/lockers");
      const candidates=data.lockers.filter(point=>point.type===quote.lockerType);
      if(!candidates.length) {setError("Jelenleg nincs választható automata ehhez a csomaghoz.");return;}
      setLockers(candidates);setOpen(true);
    } catch(e) {setError(customOrderError(e,"Nem érhető el az automaták listája."));}
    finally {setBusy(false);}
  }
  async function accept(event) {
    event.preventDefault();
    if(sending.current || !locker || !agreed) return;
    sending.current=true;setBusy(true);setError("");
    try {
      const {data}=await axios.post(endpoint+"/accept",{revision:quote.revision,totalHuf:quote.totalHuf,termsVersion:quote.termsVersion,phone,lockerId:locker.place_id});
      setQuote(data);request.current={id,promise:Promise.resolve({data})};
    } catch(e) {setError(customOrderError(e,"Az elfogadás nem sikerült. Ha megszakadt a kapcsolat, próbáld újra ugyanazokkal az adatokkal."));}
    finally {sending.current=false;setBusy(false);}
  }
  return <Box maxW="3xl" mx="auto" p={{base:"4",md:"8"}} minH="60vh">
    <Stack spacing="4">
      <Heading size="lg">Egyedi 3D nyomtatási ajánlat</Heading>
      {loading && <Text role="status">Az ajánlat betöltése…</Text>}
      {error && <Alert status="error">{error}</Alert>}
      {quote && <>
        <Text whiteSpace="pre-wrap">{quote.description}</Text>
        <Text>Várható gyártási idő: {quote.leadDays} nap. FOXPOST {quote.lockerType} · {quote.category}.</Text>
        <Text>Nyomtatás: {huf(quote.printingHuf)} · Szállítás: {huf(quote.shippingHuf)}</Text>
        <Text fontSize="lg" fontWeight="bold">Fizetendő összesen: {huf(quote.totalHuf)}</Text>
        {quote.status==="accepted" ? <Stack>
          <Alert status="success">Az ajánlatot elfogadtad. Rendelésazonosító: {quote.id}</Alert>
          <Text>{quote.locker.name} · {quote.locker.address}</Text>
          <Text>Gyártás: {productionStatuses[quote.productionStatus] ?? "Egyeztetés alatt"}</Text>
          <Text>Szállítás: {shipmentStatuses[quote.shipment.status] ?? "Egyeztetés alatt"}
            {quote.shipment.tracking ? " · "+quote.shipment.tracking : ""}</Text>
        </Stack> : <Stack as="form" onSubmit={accept} spacing="4">
          <Text>Ajánlat érvényes: {new Date(quote.expiresAt).toLocaleString("hu-HU",{timeZone:"Europe/Budapest"})}.</Text>
          <Button type="button" onClick={pickLocker} isLoading={busy} alignSelf="start">FOXPOST automata kiválasztása</Button>
          {locker && <Text>{locker.name} · {locker.address}</Text>}
          <FormControl isRequired><FormLabel>Címzett mobilszáma</FormLabel><Input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}/></FormControl>
          <Text>Ha a küldemény utánvétes, fizetés az átvételkor a FOXPOST-on keresztül. Itt nem történik pénzbeszedés.</Text>
          <a href={quote.termsUrl} target="_blank" rel="noopener noreferrer">Ajánlati és rendelési tájékoztató</a>
          <Checkbox isChecked={agreed} onChange={e=>setAgreed(e.target.checked)}>Elolvastam és elfogadom a feltételeket.</Checkbox>
          <Button type="submit" colorScheme="purple" isDisabled={!locker||!agreed} isLoading={busy}>Fizetési kötelezettséggel járó megrendelés</Button>
        </Stack>}
      </>}
    </Stack>
    <FoxpostLockerPicker isOpen={open} onClose={()=>setOpen(false)} lockers={lockers} onSelect={point=>{setLocker(point);setOpen(false);}}/>
  </Box>;
}
