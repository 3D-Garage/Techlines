import { useLocale } from "../i18n/LocaleProvider";
import { customStatusLabel, localizeUiError, formatUi } from "../i18n/ui";
import {
  Alert, AlertIcon, Badge, Box, Button, Flex, FormControl, FormLabel, Heading, Select,
  Spinner, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr,
} from "@chakra-ui/react";
import axios from "axios";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link as ReactLink, Navigate, useLocation } from "react-router-dom";
import { customOrderError, customOrderStatuses, formatOrderDate } from "../utils/customOrders";

export const CustomOrderStatus = ({ status }) => {
  const { messages: { ui } } = useLocale();
  const display = customOrderStatuses[status];
  return <Badge colorScheme={display?.color || "gray"}>{customStatusLabel(status, ui)}</Badge>;
};

const AdminCustomOrdersScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const { userInfo } = useSelector((state) => state.user);
  const location = useLocation();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ orders: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const token = userInfo?.isAdmin === true ? userInfo.token : null;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let needsPageRefresh = false;
    setLoading(true);
    setError("");
    axios.get("/api/custom-orders", {
      headers: { Authorization: `Bearer ${token}` },
      params: { page, ...(status ? { status } : {}) }, signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const lastPage = Math.max(1, data.pages);
      if (page > lastPage) {
        needsPageRefresh = true;
        setPage(lastPage);
      } else setResult(data);
    })
      .catch((requestError) => { if (!controller.signal.aborted) setError(customOrderError(requestError, "A kérések betöltése nem sikerült.")); })
      .finally(() => { if (!controller.signal.aborted && !needsPageRefresh) setLoading(false); });
    return () => controller.abort();
  }, [token, page, status, attempt]);

  if (!userInfo) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!token) return <Box maxW="3xl" mx="auto" p="8" minH="80vh"><Alert status="error"><AlertIcon />{ui.youNeedAdministratorAccessToViewThis}</Alert><Button as={ReactLink} to="/products" mt="4">{ui.backToProducts}</Button></Box>;

  return (
    <Box minH="80vh" maxW="8xl" mx="auto" px={{ base: 4, md: 8 }} py="10">
      <Button as={ReactLink} to="/admin-console" variant="link" colorScheme="purple" mb="6">{ui.backToAdmin}</Button>
      <Heading size="lg" mb="6">{ui.customOrders}</Heading>
      <Flex gap="4" align="end" justify="space-between" mb="6" flexWrap="wrap">
        <FormControl maxW="sm">
          <FormLabel htmlFor="custom-order-status-filter">{ui.filterByStatus}</FormLabel>
          <Select id="custom-order-status-filter" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} focusBorderColor="purple.500">
            <option value="">{ui.allStatuses}</option>
            {Object.keys(customOrderStatuses).map((value) => <option key={value} value={value}>{customStatusLabel(value, ui)}</option>)}
          </Select>
        </FormControl>
        <Button variant="outline" colorScheme="purple" isDisabled={loading} onClick={() => setAttempt((current) => current + 1)}>{ui.refresh}</Button>
      </Flex>
      {error && <Alert status="error" mb="4"><AlertIcon />{localizeUiError(error, ui, ui.couldNotLoadTheRequests)}</Alert>}
      {loading ? <Spinner label={ui.loadingRequests} color="purple.500" /> : !error && (
        <>
          <Text mb="4">{ui.total2} {formatUi(result.total === 1 ? ui.countRequest : ui.countRequests, { count: result.total })}</Text>
          {result.orders.length === 0 ? <Text>{ui.noRequestsMatchThisFilterYet}</Text> : (
            <TableContainer><Table size="sm"><Thead><Tr>
              <Th>{ui.received}</Th><Th>{ui.customer2}</Th><Th>{ui.status}</Th><Th>{ui.modelFile}</Th><Th>{ui.notification}</Th><Th>{ui.request}</Th>
            </Tr></Thead><Tbody>{result.orders.map((order) => <Tr key={order._id}>
              <Td>{formatOrderDate(order.createdAt, locale)}</Td>
              <Td><Text>{order.customerName}</Text><Text fontSize="xs">{order.customerEmail}</Text><Text fontSize="xs">{order.customerPhone}</Text></Td>
              <Td><CustomOrderStatus status={order.status} /></Td>
              <Td>{order.modelFile ? ui.attached : ui.none}</Td>
              <Td>{order.notification?.status === "failed" ? <Badge colorScheme="red">{ui.failed}</Badge> : order.notification?.status === "sent" ? ui.sent : ui.pending}</Td>
              <Td><Button as={ReactLink} to={`/admin/custom-orders/${order._id}`} variant="outline" size="sm" colorScheme="purple">{ui.details}</Button><Text mt="1" fontSize="xs">{order._id}</Text></Td>
            </Tr>)}</Tbody></Table></TableContainer>
          )}
          {result.pages > 1 && <Flex mt="6" gap="4" align="center">
            <Button isDisabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{ui.previous}</Button>
            <Text>{formatUi(ui.pagePageOfTotal, {page, total: result.pages})}</Text>
            <Button isDisabled={page >= result.pages} onClick={() => setPage((current) => current + 1)}>{ui.next}</Button>
          </Flex>}
        </>
      )}
    </Box>
  );
};

export default AdminCustomOrdersScreen;
