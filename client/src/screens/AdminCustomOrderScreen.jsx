import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError, customStatusLabel } from "../i18n/ui";
import {
  Alert, AlertIcon, Box, Button, Divider, FormControl, FormErrorMessage, FormLabel, Heading,
  Select, SimpleGrid, Spinner, Stack, Text, Textarea, useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { Link as ReactLink, Navigate, useLocation, useParams } from "react-router-dom";
import { CustomOrderStatus } from "./AdminCustomOrdersScreen";
import { customOrderError, customOrderStatuses, formatFileSize, formatOrderDate } from "../utils/customOrders";

const Detail = ({ label, children }) => <Box><Text fontWeight="semibold" mb="1">{label}</Text><Text whiteSpace="pre-wrap" overflowWrap="anywhere">{children || "—"}</Text></Box>;

const AdminCustomOrderScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const { id } = useParams();
  const { userInfo } = useSelector((state) => state.user);
  const location = useLocation();
  const toast = useToast();
  const [order, setOrder] = useState(null);
  const [status, setStatus] = useState("new");
  const [adminNotes, setAdminNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [attempt, setAttempt] = useState(0);
  const savingRef = useRef(false);
  const token = userInfo?.isAdmin === true ? userInfo.token : null;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setOrder(null);
    axios.get(`/api/custom-orders/${id}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) { setOrder(data); setStatus(data.status); setAdminNotes(data.adminNotes || ""); }
      })
      .catch((requestError) => { if (!controller.signal.aborted) setError(customOrderError(requestError, "A kérés betöltése nem sikerült.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, attempt]);

  if (!userInfo) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!token) return <Box maxW="3xl" mx="auto" p="8" minH="80vh"><Alert status="error"><AlertIcon />{ui.youNeedAdministratorAccessToViewThis}</Alert><Button as={ReactLink} to="/products" mt="4">{ui.backToProducts}</Button></Box>;

  const save = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    setFieldErrors({});
    try {
      const { data } = await axios.patch(`/api/custom-orders/${id}/status`, { status, adminNotes }, { headers: { Authorization: `Bearer ${token}` } });
      setOrder(data);
      setStatus(data.status);
      setAdminNotes(data.adminNotes || "");
      toast({ description: ui.statusAndStaffNoteSaved, status: "success", isClosable: true });
    } catch (requestError) {
      setSaveError(customOrderError(requestError, "A módosítások mentése nem sikerült."));
      const errors = requestError.response?.data?.errors;
      if (errors && typeof errors === "object") setFieldErrors(Object.fromEntries(Object.entries(errors).filter(([, value]) => typeof value === "string")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const download = async () => {
    setDownloading(true);
    setDownloadError("");
    try {
      const { data } = await axios.get(`/api/custom-orders/${id}/file`, { headers: { Authorization: `Bearer ${token}` }, responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = order.modelFile.originalName || `model${order.modelFile.extension}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (_error) {
      setDownloadError("A modellfájl letöltése nem sikerült. Próbáld újra később.");
    } finally { setDownloading(false); }
  };

  return (
    <Box minH="80vh" maxW="5xl" mx="auto" px={{ base: 4, md: 8 }} py="10">
      <Button as={ReactLink} to="/admin/custom-orders" variant="link" colorScheme="purple" mb="6">{ui.backToCustomOrders}</Button>
      <Heading size="lg" mb="6">{ui.customRequestDetails}</Heading>
      {loading && <Spinner label={ui.loadingRequest} color="purple.500" />}
      {error && <Stack><Alert status="error"><AlertIcon />{localizeUiError(error, ui, ui.couldNotLoadTheRequest)}</Alert><Button alignSelf="start" onClick={() => setAttempt((current) => current + 1)}>{ui.tryAgain}</Button></Stack>}
      {order && <Stack spacing="6">
        <Box><Text fontSize="sm" mb="2" overflowWrap="anywhere">{ui.id} {order._id}</Text><CustomOrderStatus status={order.status} /></Box>
        {order.notification?.status === "failed" && <Alert status="warning"><AlertIcon />{ui.theNotificationEmailCouldNotBeSent}</Alert>}
        <SimpleGrid columns={{ base: 1, md: 2 }} spacing="6">
          <Detail label={ui.customerName}>{order.customerName}</Detail>
          <Detail label={ui.emailAddress}>{order.customerEmail}</Detail>
          <Detail label={ui.phoneNumber}>{order.customerPhone}</Detail>
          <Detail label={ui.emailNotification}>{order.notification?.status === "sent" ? ui.sent : order.notification?.status === "failed" ? ui.failed : ui.pending}</Detail>
          <Detail label={ui.created}>{formatOrderDate(order.createdAt, locale)}</Detail>
          <Detail label={ui.lastUpdated}>{formatOrderDate(order.updatedAt, locale)}</Detail>
        </SimpleGrid>
        <Divider />
        <Detail label={ui.projectDescription}>{order.description}</Detail>
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing="6">
          <Detail label={ui.material}>{order.material}</Detail>
          <Detail label={ui.dimensions}>{order.dimensions}</Detail>
          <Detail label={ui.quantity2}>{order.quantity}</Detail>
        </SimpleGrid>
        <Box>
          <Heading as="h2" size="sm" mb="2">{ui.modelFile}</Heading>
          {order.modelFile ? <Stack align="start" spacing="2">
            <Text overflowWrap="anywhere">{order.modelFile.originalName}</Text>
            <Text fontSize="sm">{formatFileSize(order.modelFile.size, locale)} · {order.modelFile.extension} · {order.modelFile.mimeType}</Text>
            <Button colorScheme="purple" variant="outline" onClick={download} isLoading={downloading} loadingText={ui.downloading}>{ui.downloadModelFile}</Button>
            {downloadError && <Alert status="error"><AlertIcon />{localizeUiError(downloadError, ui, ui.couldNotDownloadTheModelFilePlease)}</Alert>}
          </Stack> : <Text>{ui.noModelFileAttached}</Text>}
        </Box>
        <Divider />
        <Stack as="form" onSubmit={save} spacing="5">
          <Heading as="h2" size="md">{ui.manageRequest}</Heading>
          {saveError && <Alert status="error"><AlertIcon />{localizeUiError(saveError, ui, ui.couldNotSaveYourChanges)}</Alert>}
          <FormControl isInvalid={Boolean(fieldErrors.status)} isDisabled={saving} maxW="sm">
            <FormLabel htmlFor="custom-order-status">{ui.status}</FormLabel>
            <Select id="custom-order-status" value={status} onChange={(event) => setStatus(event.target.value)} focusBorderColor="purple.500">
              {Object.keys(customOrderStatuses).map((value) => <option key={value} value={value}>{customStatusLabel(value, ui)}</option>)}
            </Select>
            <FormErrorMessage>{fieldErrors.status && localizeUiError(fieldErrors.status, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
          </FormControl>
          <FormControl isInvalid={Boolean(fieldErrors.adminNotes)} isDisabled={saving}>
            <FormLabel htmlFor="adminNotes">{ui.staffNoteAdministratorsOnly}</FormLabel>
            <Textarea id="adminNotes" name="adminNotes" rows={6} maxLength={10000} value={adminNotes} onChange={(event) => setAdminNotes(event.target.value)} focusBorderColor="purple.500" />
            <FormErrorMessage>{fieldErrors.adminNotes && localizeUiError(fieldErrors.adminNotes, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
          </FormControl>
          <Button type="submit" alignSelf="start" colorScheme="purple" isLoading={saving} loadingText={ui.saving}>{ui.saveChanges}</Button>
        </Stack>
      </Stack>}
    </Box>
  );
};

export default AdminCustomOrderScreen;
