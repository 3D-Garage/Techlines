import axios from "axios";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Badge, Button, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalHeader,
  ModalOverlay, Select, Stack, Text, useDisclosure } from "@chakra-ui/react";
import { getAllOrders } from "../redux/actions/adminActions";
import { useLocale } from "../i18n/LocaleProvider";

export default function Aftercare({ order, archived }) {
  const { language } = useLocale();
  const hu = language === "hu";
  const labels = hu ? {
    refund: "Visszatérítés", dispute: "Vita megnyitása", hold: "Feladás tiltása",
    release: "Vita vagy tiltás feloldása", restock: "Visszavétel készletre", discard: "Visszáru készletre vétel nélkül",
  } : {
    refund: "Refund", dispute: "Open dispute", hold: "Block dispatch",
    release: "Clear dispute or hold", restock: "Return to stock", discard: "Return without restocking",
  };
  const dispatch = useDispatch();
  const token = useSelector(state => state.user.userInfo.token);
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [action, setAction] = useState("refund");
  const [reference, setReference] = useState("");
  const [value, setValue] = useState("");
  const [product, setProduct] = useState(order.orderItems[0]?.product_id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const returned = ["restock", "discard"].includes(action);
  const blocked = order.fullyRefunded || order.disputed || order.manualHold || order.returnHold;
  const title = hu ? "Pénzügy és visszáru" : "Payments and returns";
  async function submit() {
    if (!window.confirm([order._id, labels[action], reference, value].join(" · "))) return;
    setBusy(true);
    setError(false);
    try {
      await axios.post("/api/orders/" + order._id + "/aftercare",
        { action, reference, product, amount: Number(value), qty: Number(value) },
        { headers: { Authorization: "Bearer " + token } });
      setValue("");
      setReference("");
      await dispatch(getAllOrders(archived));
      onClose();
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <Stack align="start" mt="1">
    <Text>{order.fullyRefunded ? (hu ? "Teljes visszatérítés" : "Fully refunded") :
      order.refunded ? (hu ? "Részleges visszatérítés" : "Partially refunded") : (hu ? "Fizetve" : "Paid")}</Text>
    {order.disputed && <Badge colorScheme="orange">{hu ? "Vita" : "Dispute"}</Badge>}
    {!order.isDelivered && <Badge colorScheme={blocked ? "red" : "green"}>{blocked ? (hu ? "Feladás tiltva" : "Do not ship") :
      (hu ? "Nincs pénzügyi tiltás" : "No financial hold")}</Badge>}
    <Button size="xs" onClick={onOpen}>{title}</Button>
    <Modal isOpen={isOpen} onClose={onClose} isCentered>
      <ModalOverlay /><ModalContent>
        <ModalHeader>{title} · {order._id}</ModalHeader><ModalCloseButton />
        <ModalBody pb="6"><Stack spacing="3">
          <Text>PayPal · {order.paypalCaptureId}</Text>
          <Text fontWeight="bold">{labels.refund} · {order.refunded || 0} / {order.totalPrice} Ft</Text>
          {order.aftercare?.map(event => <Text key={event.key} fontSize="sm">
            {new Date(event.at).toLocaleDateString()} · {labels[event.action]} · {event.key} {event.amount ? event.amount + " Ft" : ""}
            {event.qty ? event.qty + " × " + order.orderItems.find(i => i.product_id === event.product)?.name : ""}
          </Text>)}
          <Text>{hu ? "Csak egyeztetett eseményt rögzíts. A mentés nem indít PayPal-utalást." : "Record verified events only. Saving does not transfer money."}</Text>
          <Select aria-label={title} value={action} onChange={e => { setAction(e.target.value); setValue(""); }}>
            {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
          <Input placeholder={hu ? "Egyedi eseményazonosító" : "Unique event ID"} value={reference} onChange={e => setReference(e.target.value)} />
          {returned && <Select aria-label={labels.restock} value={product} onChange={e => setProduct(e.target.value)}>
            {order.orderItems.map(item => <option key={item._id} value={item.product_id}>{item.name}</option>)}
          </Select>}
          {(returned || action === "refund") && <Input type="number" min={1} placeholder={returned ? (hu ? "Darab" : "Quantity") : "HUF"} value={value} onChange={e => setValue(e.target.value)} />}
          {error && <Text color="red.500" role="alert">{hu ? "Ellenőrizd az adatokat és az előzményeket." : "Check inputs and history."}</Text>}
          <Button isLoading={busy} colorScheme="purple" onClick={submit}>{hu ? "Esemény rögzítése" : "Record event"}</Button>
        </Stack></ModalBody>
      </ModalContent>
    </Modal>
  </Stack>;
}
