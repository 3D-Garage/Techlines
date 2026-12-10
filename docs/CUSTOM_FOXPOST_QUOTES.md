# Egyedi FOXPOST-ajánlat (#31)

A meglévő érdeklődésből az admin ajánlatot készít. A méretkategóriához és automatatípushoz a szerver számítja a bruttó szállítási díjat. Külön megjelenik a nyomtatás, a szállítás és az összeg. A vevő az egy használatra szóló, admin által megosztott linkből kiválasztja az automatát és elfogadja az ajánlatot. A rögzített árat további díjváltozások nem írják át. Az elfogadás nem PayPal-tranzakció és nem foglal katalóguskészletet.

## Engedélyezés stagingen

1. A funkció alapból ki van kapcsolva. A konfigurációt a backend kapja meg. Csak ellenőrzött saját díjtábla és közzétett, jóváhagyott tájékoztató mellett állítsd a `CUSTOM_FOXPOST_QUOTES_ENABLED` értéket `true`-ra.
2. `APP_BASE_URL`: a frontend ugyanazon HTTPS origója, amelyen a `/api` végpontok elérhetők. A reverse proxy a `/custom-quote/:id` URL-t irányítsa a React alkalmazásra. A `CUSTOM_FOXPOST_QUOTE_TERMS_PATH` ugyanazon origin alatti abszolút útvonal, a `CUSTOM_FOXPOST_QUOTE_TERMS_VERSION` az elfogadott dokumentum verziója. Új szöveghez publikálj megőrzött verziót, ne írd felül az előzőt. A link nem kerül URL querybe, a böngésző a fragmentumot eltávolítja. A reverse proxy/APM ne rögzítse e végpontok kérés- vagy választörzsét, illetve cookie-jait.
3. `CUSTOM_FOXPOST_TARIFF_JSON`: JSON a szerződésből. Az alábbi összeg és méret **kizárólag tesztadat**, nem FOXPOST-tarifa:

```json
{"version":"staging-only","currency":"HUF","rows":[{"method":"locker","lockerType":"A-BOX","category":"M","maxMm":[100,200,300],"maxGrams":5000,"grossHuf":1600,"rotate":false,"source":"TEST ONLY","validFrom":"2026-01-01T00:00:00Z","validUntil":"2027-01-01T00:00:00Z"}]}
```

A határidő eleje inkluzív, a vége exkluzív. Egy típushoz és kategóriához ugyanarra az időre egy sor lehet. Új konfigurációhoz új verzió és egységes rollout szükséges minden backend példányon. Hiányos vagy érvénytelen lista mellett nincs árazási fallback. A szerződés nettó díja nem azonos a jóváhagyott bruttó vevői díjjal. A feltételek szövegét, számlázást, engedett rekesz-, tömeg- és utánvétértékeket üzletileg, illetve jogilag az élesítés előtt ellenőrizd.

## Használat és korlátok

- Az admin elküldi az ügyfélnek a böngészőben előállított linket a meglévő kapcsolattartási csatornán. Új link érvényteleníti a korábbit és az ahhoz tartozó munkamenetet. A beváltott munkamenet egy óra, a nyitott ajánlat hét nap. Lejárt vagy már beváltott linkhez kérhető új, admin által küldött link. Automatikus e-mail nincs.
- A vevői elfogadás az ajánlat egy verzióját és a szállítási adatot egyetlen MongoDB-dokumentum feltételes írásával zárolja. Azonos ismétlés ugyanazt a rendelésazonosítót adja. Azonos összeg mellett sem lehet észrevétlenül lecserélni az elfogadott pontot. Nem szükséges meglévő érdeklődéseket migrálni.
- Három külön állapot: ajánlat, gyártás, szállítás. Feladás csak kész gyártás és ismét egyeztetett automata mellett. Kézi tracking; a FOXPOST-szállítás, címke és pénzbeszedés továbbra is a FOXPOST felületén intézendő. A Techlinesban nincs „fizetve” kapcsoló.
- Ismeretlen vagy eltűnt átvételi pontnál **Várakozik**; nincs automatikus helyettesítés és nincs automatikus felár. Elfogadás utáni érdemi módosítás esetén egyeztesd az ügyféllel, és ha még nem adtad át, zárd le a korábbi ügyet dokumentáltan (a FOXPOST-nál a címkét is érvénytelenítve), majd új érdeklődéshez készíts jóváhagyott ajánlatot. A korábbi elfogadás adatai visszanézhetők. A pilot egy magyarországi automata, egy csomag; többcsomagos és házhozszállítási ügylet, közvetlen carrier integráció nem része.
- Kikapcsolás megállítja a publikálást és az új elfogadást. A korábbi elfogadott rendelések olvasása és kézi szállítási ügyintézése megmarad.

## Ellenőrzés

`npm run test:server`, `npm test --prefix client -- --watchAll=false --runInBand`, `npm run build --prefix client`, majd `npm run test:browser`. Javasolt külön staging próba saját tarifatáblával, előbb tesztadatokon, feladás és fizetés nélkül. A jelenlegi checkout és PayPal változatlan.
