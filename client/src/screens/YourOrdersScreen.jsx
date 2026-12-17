import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import { Alert, AlertDescription, AlertIcon, AlertTitle, Badge, Box, Button, ListItem, Spinner, Table, TableContainer, Tbody, Td, Text, Th, Thead, Tr, UnorderedList } from "@chakra-ui/react";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, useLocation } from "react-router-dom";
import { getUserOrders } from "../redux/actions/userActions";
import OrderShippingDetails from "../components/OrderShippingDetails";
import "./YourOrdersScreen.css";

const YourOrdersScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const dispatch = useDispatch();
  const location = useLocation();
  const { loading, error, orders, userInfo } = useSelector((state) => state.user);

  useEffect(() => { if (userInfo) dispatch(getUserOrders()); }, [dispatch, userInfo]);

  if (!userInfo) return <Navigate to="/login" replace state={{ from: location }} />;
  if (loading) return <Box minH="100vh" textAlign="center" pt="20"><Spinner color="purple.500" size="xl" /></Box>;
  if (error) return <Alert status="error"><AlertIcon /><AlertTitle>{ui.somethingWentWrong}</AlertTitle><AlertDescription>{localizeUiError(error, ui, ui.couldNotLoadYourOrders)}</AlertDescription></Alert>;

  return (
    <Box className="your-orders-print" minH="100vh" maxW="7xl" mx="auto" px={{ base: 4, md: 8 }} py="10">
      <Text fontSize="2xl" fontWeight="extrabold" mb="6">{ui.yourOrders}</Text>
      {orders.length === 0 ? <Alert status="info"><AlertIcon />{ui.youHaveNotPlacedAnOrderYet}</Alert> : (
        <TableContainer className="your-orders-table" borderWidth="1px" rounded="xl">
          <Table variant="simple">
            <Thead><Tr><Th>{ui.order}</Th><Th>{ui.date}</Th><Th>{ui.items}</Th><Th>{ui.total}</Th><Th>{ui.shipping}</Th><Th>{ui.delivery}</Th><Th className="your-orders-print-action" /></Tr></Thead>
            <Tbody>{orders.map((order) => (
              <Tr key={order._id}>
                <Td fontFamily="mono" fontSize="xs">{order._id}</Td>
                <Td>{new Date(order.createdAt).toLocaleDateString(locale)}</Td>
                <Td><UnorderedList>{order.orderItems.map((item) => <ListItem key={item._id}>{item.qty} × {item.name}</ListItem>)}</UnorderedList></Td>
                <Td>{Number(order.totalPrice).toLocaleString("hu-HU")} Ft</Td>
                <Td className="your-orders-shipping"><OrderShippingDetails order={order} /></Td>
                <Td><Badge className="your-orders-delivery" colorScheme={order.isDelivered ? "green" : "purple"}>{order.isDelivered ? ui.delivered : ui.processing}</Badge></Td>
                <Td className="your-orders-print-action"><Button size="sm" variant="outline" colorScheme="purple" onClick={() => window.print()}>{ui.print}</Button></Td>
              </Tr>
            ))}</Tbody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default YourOrdersScreen;
