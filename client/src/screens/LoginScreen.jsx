import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import {
  Box,
  Button,
  Container,
  FormControl,
  Heading,
  Stack,
  HStack,
  Text,
  useBreakpointValue,
  Alert,
  AlertIcon,
  AlertDescription,
  AlertTitle,
  useToast,
} from "@chakra-ui/react";
import { useEffect } from "react";
import { Formik } from "formik";
import * as Yup from "yup";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate, Link as ReactLink, useLocation } from "react-router-dom";
import PasswordTextField from "../components/PasswordTextField";
import TextField from "../components/TextField";
import { login } from "../redux/actions/userActions";
import { FaUser } from "react-icons/fa";

//TODO: redefine password length
const LoginScreen = () => {
  const { messages: { ui } } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const redirect = "/products";
  const toast = useToast();

  const user = useSelector((state) => state.user);
  const { loading, error, userInfo } = user;

  const headingBR = useBreakpointValue({ base: "xs", md: "sm" });
  const boxBR = useBreakpointValue({ base: "transparent", md: "bg-surface" });

  useEffect(() => {
    if (userInfo) {
      if (location.state?.from) {
        navigate(location.state.from);
      } else {
        navigate(redirect);
      }
      toast({
        description: ui.signedInSuccessfully,
        status: "success",
        isClosable: true,
      });
    }
  }, [userInfo, redirect, error, navigate, toast, location.state, ui]);

  return (
    <Formik
      initialValues={{ email: "", password: "", code: "" }}
      validationSchema={Yup.object({
        email: Yup.string().email("invalidEmail").required("anEmailAddressIsRequired"),
        password: Yup.string()
          .min(1, "passwordMustHaveAtLeast1Character")
          .required("passwordIsRequired"),
      })}
      onSubmit={(values) => {
        dispatch(login(values.email, values.password, values.code));
      }}
    >
      {(formik) => (
        <Container maxW="lg" py={{ base: "12", md: "24" }} px={{ base: "0", md: "8" }} minH="4xl">
          {" "}
          <Stack spacing="8">
            <Stack spacing="6">
              <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
                <Heading size={headingBR}>{ui.loginToYourAccount}</Heading>
                <HStack spacing="1" justify="center">
                  <Text color="muted">{ui.donTHaveAnAccount}</Text>
                  <Button as={ReactLink} to="/registration" variant="link" colorScheme="purple">
                    {ui.signUp}
                  </Button>
                </HStack>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    color: "#d6bcfa",
                  }}
                >
                  <FaUser fontSize={"1.25rem"} />
                </div>
              </Stack>
            </Stack>
            <Box
              py={{ base: "0", md: "8" }}
              px={{ base: "4", md: "10" }}
              bg={{ boxBR }}
              boxShadow={{ base: "none", md: "xl" }}
            >
              <Stack spacing="6" as="form" onSubmit={formik.handleSubmit}>
                {error && (
                  <Alert
                    status="error"
                    flexDirection="column"
                    alignItems="center"
                    justifyContent="center"
                    textAlign="center"
                  >
                    <AlertIcon />
                    <AlertTitle>{ui.somethingWentWrong}</AlertTitle>
                    <AlertDescription>{localizeUiError(error, ui, ui.couldNotSignInCheckYourEmail)}</AlertDescription>
                  </Alert>
                )}
                <Stack spacing="5">
                  <FormControl>
                    <TextField type="text" name="email" placeholder="you@example.com" label={ui.email} />
                    <PasswordTextField
                      type="password"
                      name="password"
                      placeholder={ui.yourPassword}
                      label={ui.password}
                    />
                    <TextField type="text" name="code" label={ui.authenticatorCode} autoComplete="one-time-code" inputMode="numeric" />
                  </FormControl>
                </Stack>
                <Stack spacing="6">
                  <Button colorScheme="purple" size="lg" fontSize="md" isLoading={loading} type="submit">
                    {ui.signIn}
                  </Button>
                </Stack>
              </Stack>
            </Box>
          </Stack>
        </Container>
      )}
    </Formik>
  );
};

export default LoginScreen;
