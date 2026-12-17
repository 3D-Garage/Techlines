import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError, formatUi } from "../i18n/ui";
import { useParams } from "react-router-dom";
import {
  Box,
  Image,
  Text,
  Wrap,
  Stack,
  Spinner,
  Alert,
  AlertIcon,
  AlertDescription,
  AlertTitle,
  Flex,
  Badge,
  Heading,
  HStack,
  Button,
  SimpleGrid,
  useToast,
  ButtonGroup,
  IconButton,
  Square,
  Tooltip,
  Input,
  Textarea,
} from "@chakra-ui/react";
import { MinusIcon, StarIcon, AddIcon } from "@chakra-ui/icons";
import { BiPackage, BiCheckShield, BiSupport } from "react-icons/bi";
import { CgSmileNone } from "react-icons/cg";
import { useDispatch, useSelector } from "react-redux";
import { createProductReview, getProduct, resetProductError } from "../redux/actions/productAction";
import { addCartItem } from "../redux/actions/cartAction";
import { useEffect, useState } from "react";

const ProductScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const [amount, setAmount] = useState(1);
  const [comment, setComment] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [reviewBoxOpen, setReviewBoxOpen] = useState(false);
  let { id } = useParams();
  const toast = useToast();
  //redux
  const dispatch = useDispatch();
  const products = useSelector((state) => state.products);
  const { loading, error, product } = products;
  const cartContent = useSelector((state) => state.cart);
  const { cart } = cartContent;
  const { userInfo } = useSelector((state) => state.user);
  const displayedRating = product?.numberOfReviews > 0 ? Number(product.rating) : 0;

  useEffect(() => {
    dispatch(getProduct(id));
  }, [dispatch, id, cart]);

  const changeAmount = (input) => {
    if (input === "plus") {
      setAmount(amount + 1);
    }
    if (input === "minus") {
      setAmount(amount - 1);
    }
  };

  const addItem = () => {
    dispatch(addCartItem(product._id, amount));
    toast({
      description: ui.itemHasBeenAdded,
      status: "success",
      isClosable: true,
    });
  };

  const hasUserReviewed = () => Boolean(userInfo && product?.reviews?.some((review) => review.user === userInfo._id));

  const submitReview = async () => {
    if (!comment.trim()) {
      toast({ description: ui.pleaseWriteAReviewComment, status: "warning", isClosable: true });
      return;
    }
    try {
      await dispatch(createProductReview(product._id, comment, rating, title));
      toast({ description: ui.yourReviewHasBeenPublished, status: "success", isClosable: true });
      setReviewBoxOpen(false);
      setComment("");
      setTitle("");
    } catch (_error) {
      toast({ description: ui.theReviewCouldNotBePublished, status: "error", isClosable: true });
      dispatch(resetProductError());
    }
  };

  return (
    <Wrap spacing="30px" justify="center" minHeight="100vh">
      {loading ? (
        <Stack direction="row" spacing={4}>
          <Spinner
            mt={20}
            thickness="2px"
            speed="0.65s"
            emptyColor="gray.200"
            color="puple.500"
            size="xl"
          />
        </Stack>
      ) : error ? (
        <Alert status="error">
          <AlertIcon />
          <AlertTitle>{ui.oopsSomethingWentWrong}</AlertTitle>
          <AlertDescription>{localizeUiError(error, ui, ui.couldNotLoadThisProduct)}</AlertDescription>
        </Alert>
      ) : (
        // This ternary operator checks if the cart is not empty. If it's not empty, it displays the items in the cart.
        // Otherwise, if the cart length is 0 (empty), it shows a warning message using the Alert component from Chakra UI framework
        //cart.length <= 0 ? (
        //   <Alert status="warning">
        //     <AlertIcon />
        //     <AlertTitle>Your cart is empty.</AlertTitle>
        //     <AlertDescription>
        //       <Link as={ReactLink} to="/products">
        //         Click here to see our products.
        //       </Link>
        //     </AlertDescription>
        //   </Alert>
        // ) :
        product && (
          <Box
            maxW={{ base: "3xl", lg: "5xl" }}
            mx="auto"
            px={{ base: "4", md: "8", lg: "12" }}
            py={{ base: "6", md: "8", lg: "12" }}
          >
            <Stack
              direction={{ base: "column", lg: "row" }}
              align={{ base: "flex-start" }}
            >
              <Stack
                pr={{ base: "0", md: "12" }}
                spacing={{ base: "8", md: "4" }}
                flex="1.5"
                mb={{
                  base: "12",
                  md: "none",
                }}
              >
                {product.productIsNew && (
                  <Badge
                    rounded="full"
                    w="40px"
                    fontSize="0.8em"
                    colorScheme="green"
                  >
                    {ui.new}
                  </Badge>
                )}
                {product.stock === 0 && (
                  <Badge
                    rounded="full"
                    w="70px"
                    fontSize="0.8em"
                    colorScheme="red"
                  >
                    {ui.soldOut2}
                  </Badge>
                )}
                <Heading fontSize="2xl" fontWeight="extrabold">
                  {product.name}
                </Heading>
                <Stack>
                  <Box>
                    <Text fontSize={"xl"}>{product.price} Ft</Text>
                    <Flex>
                      <HStack spacing={2}>
                        <StarIcon color={displayedRating >= 1 ? "purple.500" : "gray.300"} />
                        <StarIcon
                          color={
                            displayedRating >= 2 ? "purple.500" : "gray.300"
                          }
                        />
                        <StarIcon
                          color={
                            displayedRating >= 3 ? "purple.500" : "gray.300"
                          }
                        />
                        <StarIcon
                          color={
                            displayedRating >= 4 ? "purple.500" : "gray.300"
                          }
                        />
                        <StarIcon
                          color={
                            displayedRating >= 5 ? "purple.500" : "gray.300"
                          }
                        />
                      </HStack>
                      <Text fontSize={"md"} fontWeight={"bold"} ml={"4px"}>
                        {product.numberOfReviews} {ui.reviews}
                      </Text>
                    </Flex>
                  </Box>
                  <Text>{product.description}</Text>
                  <Text fontWeight={"bold"}>{ui.quantity2}</Text>
                  <Flex
                    w={"170px"}
                    p={"5px"}
                    borderColor={"gray.200"}
                    alignItems={"center"}
                  >
                    <ButtonGroup size="sm" isAttached variant="outline">
                      <IconButton
                        borderColor={"purple.500"}
                        isDisabled={amount <= 1}
                        onClick={() => changeAmount("minus")}
                        aria-label={ui.removeFromAmount}
                        icon={<MinusIcon />}
                      />
                      <Square
                        size="32px"
                        border={"1px"}
                        borderColor={"purple.500"}
                      >
                        <Text cursor={"default"}>
                          {product.stock <= 0 ? "0" : amount}
                        </Text>
                      </Square>
                      <IconButton
                        borderColor={"purple.500"}
                        isDisabled={amount >= product.stock}
                        onClick={() => changeAmount("plus")}
                        aria-label={ui.addToAmount}
                        icon={<AddIcon />}
                      />
                    </ButtonGroup>
                  </Flex>
                  <Button
                    isDisabled={product.stock === 0}
                    colorScheme="purple"
                    onClick={() => addItem()}
                  >
                    {(() => {
                      if (product.stock === 0) {
                        return ui.soldOut2;
                      } else {
                        return ui.addToCart;
                      }
                    })()}
                  </Button>
                  <Stack width={"270px"}>
                    <Flex alignItems={"center"}>
                      <BiPackage size={"20px"} />
                      <Text fontWeight={"medium"} fontSize={"sm"} ml={"2"}>
                        {ui.freeShippingIfOrderAbove10000}
                      </Text>
                    </Flex>
                    <Flex alignItems={"center"}>
                      <BiCheckShield size={"20px"} />
                      <Text fontWeight={"medium"} fontSize={"sm"} ml={"2"}>
                        {ui.text2YearExtendedWarranty}
                      </Text>
                    </Flex>
                    <Flex alignItems={"center"}>
                      <BiSupport size={"20px"} />
                      <Text fontWeight={"medium"} fontSize={"sm"} ml={"2"}>
                        {ui.weReHereForYou247}
                      </Text>
                    </Flex>
                  </Stack>
                </Stack>
              </Stack>
              <Flex
                direction={"column"}
                align={"center"}
                flex={1}
                _dark={{ bg: "gray.900" }}
                pb={"30px"}
              >
                <Image
                  src={product.image}
                  alt={product.name}
                  border={"2px"}
                  borderColor={"purple.400"}
                  borderRadius={"10px"}
                  borderd
                />
              </Flex>
            </Stack>
            {userInfo && (
              <Box my="8">
                <Tooltip label={hasUserReviewed() ? ui.youHaveAlreadyReviewedThisProduct : ""}>
                  <Button colorScheme="purple" isDisabled={hasUserReviewed()} onClick={() => setReviewBoxOpen((open) => !open)}>
                    {ui.writeAReview}
                  </Button>
                </Tooltip>
                {reviewBoxOpen && (
                  <Stack mt="4" spacing="3">
                    <HStack>{[1, 2, 3, 4, 5].map((value) => (
                      <IconButton key={value} aria-label={formatUi(ui.countStars, {count: value})} variant="outline" onClick={() => setRating(value)} icon={<StarIcon color={rating >= value ? "purple.500" : "gray.300"} />} />
                    ))}</HStack>
                    <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={ui.reviewTitle} focusBorderColor="purple.500" />
                    <Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder={formatUi(ui.whatDoYouThinkAboutProduct, {product: product.name})} focusBorderColor="purple.500" />
                    <Button alignSelf="flex-start" colorScheme="purple" onClick={submitReview}>{ui.publishReview}</Button>
                  </Stack>
                )}
              </Box>
            )}
            <Stack>
              <Text fontSize={"xl"} fontWeight={"bold"}>
                {ui.reviews}
              </Text>
              {product.reviews.length ? (
                <SimpleGrid
                  minChildWidth="300px"
                  spacingX="40px"
                  spacingY="20px"
                >
                  {product.reviews.map((review) => (
                    <Box key={review._id}>
                      <Flex spacing="2px" alignItems={"center"}>
                        <StarIcon color={"purple.500"} />
                        <StarIcon
                          color={review.rating >= 2 ? "purple.500" : "gray.300"}
                        />
                        <StarIcon
                          color={review.rating >= 3 ? "purple.500" : "gray.300"}
                        />
                        <StarIcon
                          color={review.rating >= 4 ? "purple.500" : "gray.300"}
                        />
                        <StarIcon
                          color={review.rating >= 5 ? "purple.500" : "gray.300"}
                        />
                        <Text fontWeight={"semibold"} ml={"4px"}>
                          {review.title}
                        </Text>
                      </Flex>
                      <Box py="12px">{review.comment}</Box>
                      <Text fontSize={"sm"} color={"gray.400"}>
                        {" "}
                        {ui.by} {review.name},{" "}
                        {new Date(review.createdAt).toLocaleDateString(locale)}
                      </Text>
                    </Box>
                  ))}
                </SimpleGrid>
              ) : (
                <Flex alignItems={"center"}>
                  <Text fontWeight={"semibold"} ml={"4px"} mr={"4px"}>
                    {ui.sorryThereAreNoReviewsOnThis}{" "}
                  </Text>
                  <CgSmileNone />
                </Flex>
              )}
            </Stack>
          </Box>
        )
      )}
    </Wrap>
  );
};

export default ProductScreen;
