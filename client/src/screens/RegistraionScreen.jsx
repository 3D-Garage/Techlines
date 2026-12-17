import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import {
  Box,
  Button,
  Container,
  FormControl,
  Heading,
  HStack,
  Stack,
  Text,
  useBreakpointValue,
  AlertIcon,
  Alert,
  AlertDescription,
  AlertTitle,
  useToast,
} from "@chakra-ui/react";
import TextField from "../components/TextField";
import PasswordTextField from "../components/PasswordTextField";
import { useEffect } from "react";
import { Formik } from "formik";
import * as Yup from "yup";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, Link as ReactLink } from "react-router-dom";
import { register } from "../redux/actions/userActions";
import { FaUserPlus } from "react-icons/fa";

const RegistraionScreen = () => {
  const { messages: { ui } } = useLocale();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user);
  const { loading, error, userInfo } = user;
  const redirect = "/products";
  const toast = useToast();
  const headingBR = useBreakpointValue({ base: "xs", md: "sm" });
  const boxBR = useBreakpointValue({ base: "transparent", md: "bg-surface" });

  useEffect(() => {
    if (userInfo) {
      navigate(redirect);
      toast({
        description: ui.accountCreatedWelcomeAboard,
        status: "success",
        isClosable: true,
      });
    }
  }, [userInfo, redirect, error, navigate, toast, ui]);

  return (
    <Formik
      initialValues={{ email: "", password: "", name: "" }}
      validationSchema={Yup.object({
        name: Yup.string().required("aNameIsRequired"),
        email: Yup.string().email("invalidEmail").required("anEmailAddressIsRequired"),
        password: Yup.string()
          .min(1, "passwordMustHaveAtLeast1Character")
          .required("passwordIsRequired"),
        confirmPassword: Yup.string()
          .min(1, "passwordMustHaveAtLeast1Character")
          .required("passwordIsRequired")
          .oneOf([Yup.ref("password"), null], "passwordsMustMatch"),
      })}
      onSubmit={(values) => {
        dispatch(register(values.name, values.email, values.password));
      }}
    >
      {(formik) => (
        <Container maxW="lg" py={{ base: "12", md: "24" }} px={{ base: "0", md: "8" }} minH="4xl">
          {" "}
          <Stack spacing="8">
            <Stack spacing="6">
              <Stack spacing={{ base: "2", md: "3" }} textAlign="center">
                <Heading size={headingBR}>{ui.createAnAccount}</Heading>

                <HStack spacing="1" justify="center">
                  <Text color="muted">{ui.alreadyAUser}</Text>
                  <Button as={ReactLink} to="/login" variant="link" colorScheme="purple">
                    {ui.signIn}
                  </Button>
                </HStack>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    color: "#d6bcfa",
                  }}
                >
                  <FaUserPlus fontSize={"1.25rem"} />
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
                    <AlertDescription>{localizeUiError(error, ui, ui.couldNotCreateYourAccount)}</AlertDescription>
                  </Alert>
                )}
                <Stack spacing="5">
                  <FormControl>
                    <TextField
                      type="text"
                      name="name"
                      placeholder={ui.yourFirstAndLastName}
                      label={ui.fullName}
                    />

                    <TextField type="text" name="email" placeholder="you@example.com" label={ui.email} />
                    <PasswordTextField
                      type="password"
                      name="password"
                      placeholder={ui.yourPassword2}
                      label={ui.password}
                    />
                    <PasswordTextField
                      type="password"
                      name="confirmPassword"
                      placeholder={ui.confirmYourPassword2}
                      label={ui.confirmYourPassword2}
                    />
                  </FormControl>
                </Stack>
                <Stack spacing="6">
                  <Button colorScheme="purple" size="lg" fontSize="md" isLoading={loading} type="submit">
                    {ui.signUp}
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

export default RegistraionScreen;
