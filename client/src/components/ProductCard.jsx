import { useLocale } from "../i18n/LocaleProvider";
import {
  Flex,
  Circle,
  Box,
  Image,
  Badge,
  Icon,
  Button,
  Tooltip,
  Stack,
  Link,
  HStack,
  Text,
  useToast,
  useColorModeValue,
} from "@chakra-ui/react";
import { FiShoppingCart } from "react-icons/fi";
import { Link as ReactLink } from "react-router-dom";
import { StarIcon } from "@chakra-ui/icons";
import { useDispatch, useSelector } from "react-redux";
import { addCartItem } from "../redux/actions/cartAction";

const Rating = ({ rating, numberOfReviews }) => {
  const { messages: { ui } } = useLocale();
  const iconSize = "14px";
  const displayedRating = numberOfReviews > 0 ? Number(rating) : 0;
  return (
    <Flex>
      <HStack spacing={2}>
        <StarIcon size={iconSize} w={"14px"} color={displayedRating >= 1 ? "yellow.500" : "gray.300"} />
        <StarIcon size={iconSize} w={"14px"} color={displayedRating >= 2 ? "yellow.500" : "gray.300"} />
        <StarIcon size={iconSize} w={"14px"} color={displayedRating >= 3 ? "yellow.500" : "gray.300"} />
        <StarIcon size={iconSize} w={"14px"} color={displayedRating >= 4 ? "yellow.500" : "gray.300"} />
        <StarIcon size={iconSize} w={"14px"} color={displayedRating >= 5 ? "yellow.500" : "gray.300"} />
      </HStack>
      <Text fontSize={"md"} fontWeight={"bold"} ml={"4px"}>
        {`${numberOfReviews} ${numberOfReviews === 1 ? ui.review : ui.reviews}`}
      </Text>
    </Flex>
  );
};

const ProductCard = ({ product }) => {
  const { messages: { ui } } = useLocale();
  const dispatch = useDispatch();
  const toast = useToast();
  const cartInfo = useSelector((state) => state.cart);
  const { cart } = cartInfo;

  const addItem = (id) => {
    if (cart.some((cartItem) => cartItem.id === id)) {
      toast({
        description: ui.thisItemIsAlreadyInYourCart,
        status: "error",
        isClosable: true,
      });
    } else {
      dispatch(addCartItem(id, 1));
      toast({
        description: ui.itemHasBeenAdded,
        status: "success",
        isClosable: true,
      });
    }
  };
  return (
    <Stack
      p="3"
      spacing="3px"
      minW="240px"
      minH="450px"
      bg={useColorModeValue("white", "gray.800")}
      borderWidth="1px"
      borderColor={useColorModeValue("gray.200", "gray.700")}
      rounded="lg"
      shadow="lg"
      position="relative"
      transition="transform 0.2s ease, box-shadow 0.2s ease"
      _hover={{ transform: "translateY(-2px)", shadow: "xl" }}
    >
      {product.productIsNew && (
        <Circle size={"10px"} position="absolute" top={2} right={2} bg={"green.300"} />
      )}
      {product.stock <= 0 && <Circle size={"10px"} position="absolute" top={2} right={2} bg={"red.300"} />}
      <Image src={product.image} alt={product.name} roundedTop={"lg"} />

      <Box flex={1} maxH={5} alignItems={"baseline"}>
        {product.stock <= 0 && (
          <Badge rounded={"full"} px={2} fontSize={"0.7em"} colorScheme="red">
            {ui.soldOut}
          </Badge>
        )}
        {product.productIsNew && (
          <Badge rounded={"full"} px={2} fontSize={"0.7em"} colorScheme="green">
            {ui.new}
          </Badge>
        )}
      </Box>
      <Flex mt={1} justifyContent={"space-between"} alignContent={"center"}>
        <Link as={ReactLink} to={`/product/${product._id}`} pt={2} cursor={"pointer"}>
          <Box fontSize={"2xl"} fontWeight={"semibold"} lineHeight={"tight"}>
            {product.name}
          </Box>
        </Link>
      </Flex>
      <Flex justifyContent={"space-between"} alignContent="center">
        <Rating rating={product.rating} numberOfReviews={product.numberOfReviews} />
      </Flex>
      <Flex justify={"space-between"}>
        <Box fontSize={"md"} alignSelf={"center"}>
          {product.price + " "}
          <Box as="span" color={"gray.600"} fontSize={"md"}>
            Ft
          </Box>
        </Box>
        <Tooltip label={(product.stock <= 0) ? ui.soldOut2 : ui.addToCart} bg={"white"} placement="top" color={"gray.800"} fontSize={"1.2em"}>
          <Button
            variant={"ghost"}
            aria-label={product.stock <= 0 ? ui.soldOut : ui.addToCart}
            display={"flex"}
            isDisabled={product.stock <= 0}
            onClick={() => addItem(product._id)}
          >
            <Icon as={FiShoppingCart} h={5} w={5} alignSelf={"center"} />
          </Button>
        </Tooltip>
      </Flex>
    </Stack>
  );
};

export default ProductCard;
