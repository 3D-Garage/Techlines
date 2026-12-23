import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError, formatUi, paymentStatusLabel } from "../i18n/ui";
import {
  Alert, AlertIcon, Badge, Box, Button, Checkbox, FormControl, FormLabel, Heading, Input,
  Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay,
  Spinner, Tab, TabList, TabPanel, TabPanels, Table, TableContainer, Tabs, Tbody, Td, Text,
  Textarea, Th, Thead, Tr, useDisclosure, useToast,
} from "@chakra-ui/react";
import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link as ReactLink, Navigate, useLocation } from "react-router-dom";
import { getProducts } from "../redux/actions/productAction";
import axios from "axios";
import OrderShippingDetails from "../components/OrderShippingDetails";
import {
  createAdminProduct, deleteAdminProduct, deleteOrder, deleteUser, getAllOrders, getAllUsers,
  removeReview, restoreOrder, retryConfirmation, setDelivered, updateAdminProduct,
} from "../redux/actions/adminActions";

const emptyProduct = { name: "", image: "", brand: "", category: "", description: "", price: "", stock: "", productIsNew: false };

const receiptLabels = {
  queued: "receiptQueued", sending: "receiptSending", sent: "receiptSent", failed: "receiptFailed", disabled: "receiptDisabled",
};

const canArchive = (order) => order.paymentStatus === "COMPLETED" && order.paidAt
  && order.isDelivered && order.deliveredAt && !order.archivedAt;

const needsReview = payment => payment.status === "REVIEW" ||
  (payment.status === "PROCESSING" && Date.now() - Date.parse(payment.processingStartedAt || payment.createdAt) >= 900000);

const AdminConsoleScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const dispatch = useDispatch();
  const location = useLocation();
  const toast = useToast();
  const modal = useDisclosure();
  const { userInfo } = useSelector((state) => state.user);
  const [showArchive, setShowArchive] = useState(false);
  const { users, orders, archivedOrders, loading, error } = useSelector((state) => state.admin);
  const { products } = useSelector((state) => state.products);
  const [form, setForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);
  const [pendingPayments, setPendingPayments] = useState([]);
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const loadPending = async () => {
    try {
      const { data } = await axios.get("/api/checkout/admin/pending", { headers: { Authorization: `Bearer ${userInfo.token}` } });
      setPendingPayments(data);
      setPaymentError("");
    } catch (_error) { setPaymentError("A függő fizetések nem kérdezhetők le."); }
  };
  useEffect(() => {
    if (!userInfo?.isAdmin) return;
    const load = async () => {
      try {
        const { data } = await axios.get("/api/checkout/admin/pending", { headers: { Authorization: `Bearer ${userInfo.token}` } });
        setPendingPayments(data);
        setPaymentError("");
      } catch (_error) { setPaymentError("A függő fizetések nem kérdezhetők le."); }
    };
    void load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [userInfo]);
  const reconcilePayment = async (id) => {
    try {
      await axios.post(`/api/checkout/${id}/reconcile`, {}, { headers: { Authorization: `Bearer ${userInfo.token}` } });
      await loadPending();
      dispatch(getAllOrders());
    } catch (_error) { setPaymentError("A fizetés újraellenőrzése nem sikerült."); }
  };

  useEffect(() => {
    if (userInfo?.isAdmin === true) {
      dispatch(getAllUsers());
      dispatch(getAllOrders());
      dispatch(getProducts());
    }
  }, [dispatch, userInfo]);

  const reviews = useMemo(() => products.flatMap((product) =>
    (product.reviews || []).map((review) => ({ ...review, productId: product._id, productName: product.name }))
  ), [products]);

  if (!userInfo || userInfo.isAdmin !== true) return <Navigate to="/login" replace state={{ from: location }} />;

  const run = async (action, success) => {
    try { await dispatch(action); toast({ description: success, status: "success", isClosable: true }); }
    catch (_error) { toast({ description: ui.theOperationCouldNotBeCompleted, status: "error", isClosable: true }); }
  };

  const askAndRun = (message, action, success) => {
    if (window.confirm(message)) run(action, success);
  };

  const openNewProduct = () => { setEditingId(null); setForm(emptyProduct); modal.onOpen(); };
  const openEditProduct = (product) => {
    setEditingId(product._id);
    setForm({ name: product.name, image: product.image, brand: product.brand, category: product.category, description: product.description, price: product.price, stock: product.stock, productIsNew: product.productIsNew, inventoryVersion: product.inventoryVersion ?? 0 });
    modal.onOpen();
  };
  const updateField = (event) => {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
  };
  const saveProduct = async () => {
    const action = editingId ? updateAdminProduct(editingId, form) : createAdminProduct(form);
    await run(action, editingId ? ui.productUpdated : ui.productCreated);
    modal.onClose();
  };

  return (
    <Box minH="100vh" maxW="8xl" mx="auto" px={{ base: 4, md: 8 }} py="10">
      <Heading fontSize="2xl" mb="6">{ui.text3dGarageAdminConsole}</Heading>
      <Button as={ReactLink} to="/admin/custom-orders" colorScheme="purple" mb="6">{ui.customOrders}</Button>
      {error && <Alert status="error" mb="4"><AlertIcon />{localizeUiError(error, ui, ui.theOperationCouldNotBeCompleted)}</Alert>}
      {loading && <Spinner color="purple.500" mb="4" />}
      <Tabs colorScheme="purple" variant="enclosed" isLazy>
        <TabList overflowX="auto"><Tab>{ui.users}</Tab><Tab>{ui.products}</Tab><Tab>{ui.reviews}</Tab><Tab>{ui.orders}</Tab><Tab>{ui.pendingPayments}</Tab></TabList>
        <TabPanels>
          <TabPanel px="0">
            <TableContainer><Table size="sm"><Thead><Tr><Th>{ui.name}</Th><Th>{ui.email}</Th><Th>{ui.registered}</Th><Th>{ui.role}</Th><Th /></Tr></Thead>
              <Tbody>{users.map((user) => <Tr key={user._id}>
                <Td>{user.name}{user._id === userInfo._id ? " (You)" : ""}</Td><Td>{user.email}</Td>
                <Td>{new Date(user.createdAt).toLocaleDateString(locale)}</Td><Td><Badge colorScheme={user.isAdmin ? "purple" : "gray"}>{user.isAdmin ? ui.admin : ui.customer}</Badge></Td>
                <Td><Button size="xs" colorScheme="red" variant="outline" isDisabled={user._id === userInfo._id} onClick={() => askAndRun(formatUi(ui.removeName, {name: user.name}), deleteUser(user._id), ui.userRemoved)}>{ui.remove}</Button></Td>
              </Tr>)}</Tbody>
            </Table></TableContainer>
          </TabPanel>
          <TabPanel px="0">
            <Button colorScheme="purple" mb="4" onClick={openNewProduct}>{ui.addProduct}</Button>
            <TableContainer><Table size="sm"><Thead><Tr><Th>{ui.product}</Th><Th>{ui.brand}</Th><Th>{ui.category}</Th><Th isNumeric>{ui.price}</Th><Th isNumeric>{ui.stock}</Th><Th /></Tr></Thead>
              <Tbody>{products.map((product) => <Tr key={product._id}>
                <Td>{product.name}</Td><Td>{product.brand}</Td><Td>{product.category}</Td><Td isNumeric>{Number(product.price).toLocaleString("hu-HU")} Ft</Td><Td isNumeric>{product.stock}</Td>
                <Td><Button size="xs" mr="2" colorScheme="purple" variant="outline" onClick={() => openEditProduct(product)}>{ui.edit}</Button><Button size="xs" colorScheme="red" variant="outline" onClick={() => askAndRun(formatUi(ui.removeName, {name: product.name}), deleteAdminProduct(product._id), ui.productRemoved)}>{ui.remove}</Button></Td>
              </Tr>)}</Tbody>
            </Table></TableContainer>
          </TabPanel>
          <TabPanel px="0">
            {reviews.length === 0 ? <Text>{ui.noReviewsYet}</Text> : <TableContainer><Table size="sm"><Thead><Tr><Th>{ui.product}</Th><Th>{ui.customer}</Th><Th>{ui.rating}</Th><Th>{ui.review}</Th><Th /></Tr></Thead>
              <Tbody>{reviews.map((review) => <Tr key={review._id}><Td>{review.productName}</Td><Td>{review.name}</Td><Td>{review.rating}/5</Td><Td maxW="sm" whiteSpace="normal"><Text fontWeight="bold">{review.title}</Text>{review.comment}</Td>
                <Td><Button size="xs" colorScheme="red" variant="outline" onClick={() => askAndRun(ui.removeThisReview, removeReview(review.productId, review._id), ui.reviewRemoved)}>{ui.remove}</Button></Td></Tr>)}</Tbody>
            </Table></TableContainer>}
          </TabPanel>
          <TabPanel px="0">
            <Checkbox mb="4" isDisabled={loading} isChecked={showArchive} onChange={(event) => {
              const archived = event.target.checked;
              setShowArchive(archived);
              dispatch(getAllOrders(archived));
            }}>{ui.showArchivedOrders}</Checkbox>
            <Button size="sm" ml="4" mb="4" isDisabled={loading} onClick={() => dispatch(getAllOrders(showArchive))}>{ui.refresh}</Button>
            {!showArchive && <Text mb="3" fontSize="sm">{ui.archiveEligibility}</Text>}
            {showArchive && !loading && !error && !archivedOrders.length && <Text>{ui.emptyOrderArchive}</Text>}
            <TableContainer><Table size="sm"><Thead><Tr><Th>{ui.order}</Th><Th>{ui.customer}</Th><Th>{ui.address}</Th><Th>{ui.items}</Th><Th isNumeric>{ui.total}</Th><Th>{ui.status}</Th><Th>{ui.receiptEmail}</Th><Th /></Tr></Thead>
              <Tbody>{(showArchive ? archivedOrders : orders).map((order) => <Tr key={order._id}>
                <Td>
                  <Text fontFamily="mono" fontSize="xs">{order._id}</Text>
                  <Text mt="1">{new Date(order.createdAt).toLocaleDateString(locale)}</Text>
                  {showArchive && order.archivedAt && <Text fontSize="xs">{ui.archivedOn} {new Date(order.archivedAt).toLocaleDateString(locale)}</Text>}
                </Td>
                <Td>{order.username}<br /><Text fontSize="xs">{order.email}</Text></Td>
                <Td><OrderShippingDetails order={order} admin /></Td>
                <Td>{order.orderItems.map((item) => <Text key={item._id}>{item.qty} × {item.name}</Text>)}</Td><Td isNumeric>{Number(order.totalPrice).toLocaleString("hu-HU")} Ft</Td>
                <Td><Badge colorScheme={order.isDelivered ? "green" : "purple"}>{order.isDelivered ? ui.delivered : ui.processing}</Badge></Td>
                <Td>
                  {order.confirmation ? (
                    <Box>
                      <Text>{ui[receiptLabels[order.confirmation.state]] || "—"}</Text>
                      {order.confirmation.nextAt && order.confirmation.attempts > 0 && (
                        <Text fontSize="xs">{ui.receiptNext} {new Date(order.confirmation.nextAt).toLocaleString(locale)}</Text>
                      )}
                      {order.confirmation.state === "failed" && (
                        <Button mt="1" size="xs" colorScheme="purple" isDisabled={loading}
                          onClick={() => run(retryConfirmation(order._id, showArchive), ui.receiptQueued)}>
                          {ui.receiptRetry}
                        </Button>
                      )}
                    </Box>
                  ) : "—"}
                </Td>
                <Td>
                  {showArchive ? (
                    <Button size="xs" colorScheme="purple" isDisabled={loading}
                      onClick={() => askAndRun(ui.restoreThisOrder, restoreOrder(order._id), ui.orderRestored)}>
                      {ui.restoreOrder}
                    </Button>
                  ) : (
                    <>
                      {!order.isDelivered && <Button size="xs" colorScheme="purple" mr="2"
                        isDisabled={loading || order.paymentStatus !== "COMPLETED" || !order.checkoutId}
                        onClick={() => run(setDelivered(order._id), ui.orderMarkedDelivered)}>{ui.delivered}</Button>}
                      <Button size="xs" variant="outline" isDisabled={loading || !canArchive(order)}
                        onClick={() => askAndRun(ui.archiveThisOrder, deleteOrder(order._id), ui.orderArchived)}>{ui.archive}</Button>
                    </>
                  )}
                </Td>
              </Tr>)}</Tbody>
            </Table></TableContainer>
          </TabPanel>
          <TabPanel px="0">
            {paymentError && <Alert status="error"><AlertIcon />{localizeUiError(paymentError, ui, ui.couldNotLoadPendingPayments)}</Alert>}
            <Alert status={pendingPayments.some(needsReview) ? "warning" : "info"} mb="4" rounded="md">
              <AlertIcon />
              {locale === "hu-HU" ? "Egyeztetést igényel" : "Needs reconciliation"} · {pendingPayments.filter(needsReview).length}
              {" — "}{locale === "hu-HU" ? "Kézi ellenőrzés vagy legalább 15 perce folyamatban lévő fizetés." : "Review or processing for 15 minutes or more."}
            </Alert>
            <Button onClick={loadPending} mb="4">{ui.refresh}</Button>
            <Checkbox ml="4" mb="4" colorScheme="purple" isChecked={urgentOnly} onChange={event => setUrgentOnly(event.target.checked)}>
              {locale === "hu-HU" ? "Csak a sürgős tételek" : "Only urgent items"}
            </Checkbox>
            <TableContainer><Table size="sm"><Thead><Tr><Th>{ui.checkout}</Th><Th>PayPal</Th><Th>{ui.status}</Th><Th>{ui.reservation}</Th><Th>{ui.issue}</Th><Th /></Tr></Thead>
              <Tbody>{pendingPayments.filter(p => !urgentOnly || needsReview(p)).map((payment) => <Tr key={payment._id}>
                <Td>{payment._id}</Td><Td>{payment.paypalOrderId}</Td><Td>{paymentStatusLabel(payment.status, ui)}
                  {needsReview(payment) && <Badge ml="2" colorScheme="orange">{locale === "hu-HU" ? "Sürgős" : "Urgent"}</Badge>}
                </Td><Td>{paymentStatusLabel(payment.reservation, ui)}</Td><Td>{paymentStatusLabel(payment.issue, ui)}</Td>
                <Td><Button size="xs" onClick={() => reconcilePayment(payment._id)}>{ui.recheck}</Button></Td>
              </Tr>)}</Tbody>
            </Table></TableContainer>
          </TabPanel>
        </TabPanels>
      </Tabs>

      <Modal isOpen={modal.isOpen} onClose={modal.onClose} size="xl">
        <ModalOverlay /><ModalContent><ModalHeader>{editingId ? ui.editProduct : ui.addProduct}</ModalHeader><ModalCloseButton aria-label={ui.close} />
          <ModalBody>{[
            ["name", ui.name], ["image", ui.imageUrl], ["brand", ui.brand], ["category", ui.category], ["price", ui.priceFt], ["stock", ui.stock],
          ].map(([name, label]) => <FormControl key={name} mb="3" isRequired><FormLabel>{label}</FormLabel><Input name={name} value={form[name]} onChange={updateField} focusBorderColor="purple.500" type={name === "price" || name === "stock" ? "number" : "text"} /></FormControl>)}
            <FormControl mb="3" isRequired><FormLabel>{ui.description}</FormLabel><Textarea name="description" value={form.description} onChange={updateField} focusBorderColor="purple.500" /></FormControl>
            <Checkbox name="productIsNew" isChecked={form.productIsNew} onChange={updateField} colorScheme="purple">{ui.newProductBadge}</Checkbox>
          </ModalBody><ModalFooter><Button variant="ghost" mr="3" onClick={modal.onClose}>{ui.cancel}</Button><Button colorScheme="purple" onClick={saveProduct}>{ui.save}</Button></ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
};

export default AdminConsoleScreen;
