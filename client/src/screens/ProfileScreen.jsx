import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import {
  Box,
  Button,
  FormControl,
  Heading,
  Stack,
  Alert,
  AlertIcon,
  AlertDescription,
  AlertTitle,
  Flex,
  Card,
  CardHeader,
  CardBody,
  StackDivider,
  useToast,
} from "@chakra-ui/react";
import TextField from "../components/TextField";
import PasswordTextField from "../components/PasswordTextField";
import { useEffect } from "react";
import { Formik } from "formik";
import * as Yup from "yup";
import { useDispatch, useSelector } from "react-redux";
import { logout, updateProfile, resetUpdateSuccess } from "../redux/actions/userActions";
import { useLocation } from "react-router";
import { Navigate } from "react-router-dom";

const ProfileScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user);
  const { userInfo, error, loading, updateSuccess } = user;
  const location = useLocation();
  const toast = useToast();

  useEffect(() => {
    if (updateSuccess) {
      toast({
        description: ui.profileSaved,
        status: "success",
        isClosable: true,
      });
      dispatch(resetUpdateSuccess());
    }
  }, [dispatch, toast, updateSuccess, ui]);

  return userInfo ? (
    <Formik
      initialValues={{
        email: userInfo.email,
        currentPassword: "",
        password: "",
        name: userInfo.name,
        confirmPassword: "",
      }}
      validationSchema={Yup.object({
        name: Yup.string().required("aNameIsRequired"),
        email: Yup.string().email("invalidEmail").required("anEmailAddressIsRequired"),
        password: Yup.string().test("password-length", ui.passwordMustBeAtLeast6Characters,
          (value) => !value || (value.length >= 6 && Boolean(value.trim()))),
        confirmPassword: Yup.string().oneOf([Yup.ref("password")], "passwordsMustMatch")
          .when("password", { is: (value) => Boolean(value), then: (schema) => schema.required("confirmYourPassword") }),
      })}
      onSubmit={(values) => {
        dispatch(updateProfile(userInfo._id, values.name, values.email, values.password, values.currentPassword));
      }}
    >
      {(formik) => (
        <Box
          minH={"100vh"}
          maxW={{ base: "3xl", lg: "7xl" }}
          mx={"auto"}
          px={{ base: "4", md: "8", lg: "12" }}
          py={{ base: "6", md: "8", lg: "12" }}
        >
          <Stack spacing={10} direction={{ base: "column", lg: "row" }} align={{ lg: "flex-start" }}>
            <Stack flex={"1.5"} mb={{ base: "2xl", md: "none" }}>
              <Heading fontSize={"2xl"} fontWeight={"extrabold"}>
                {ui.profile}
              </Heading>
              <Stack spacing={6}>
                <Stack spacing={6} as={"form"} onSubmit={formik.handleSubmit}>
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
                      <AlertDescription>{localizeUiError(error, ui, ui.couldNotSaveYourProfile)}</AlertDescription>
                    </Alert>
                  )}
                  <Stack spacing={5}>
                    <FormControl>
                      <TextField
                        type="text"
                        name="name"
                        placeholder={ui.yourFirstAndLastName}
                        label={ui.fullName}
                      />
                      <TextField type="text" name="email" placeholder="you@example.com" label={ui.email} />
                      <PasswordTextField name="currentPassword" type="password" label={ui.currentPassword} placeholder={ui.currentPassword} />
                      <Box fontSize="sm">{ui.passwordRevokes}</Box>
                      <PasswordTextField
                        type="password"
                        name="password"
                        placeholder={ui.leaveBlankToKeepYourCurrentPassword}
                        label={ui.newPasswordOptional}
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
                      {ui.save}
                    </Button>
                  </Stack>
                </Stack>
              </Stack>
            </Stack>
            <Flex direction="column" align="center" flex="1">
              <Card border={"1px"} borderColor={"whiteAlpha.300"}>
                <CardHeader>
                  <Heading size="md">{ui.userReport}</Heading>
                </CardHeader>
                <CardBody>
                  <Stack divider={<StackDivider />} spacing="4">
                    <Box pt="2" fontSize="sm">
                      {ui.registerOn} {new Date(userInfo.createdAt).toLocaleDateString(locale)}
                    </Box>
                  </Stack>
                    <Button colorScheme="red" variant="outline" onClick={async () => {
                      if (window.confirm(ui.logoutAll) && !await dispatch(logout(true))) {
                        toast({ description: ui.logoutFailed, status: "error" });
                      }
                    }}>{ui.logoutAll}</Button>
                </CardBody>
              </Card>
            </Flex>
          </Stack>
        </Box>
      )}
    </Formik>
  ) : (
    <Navigate to="/login" replace={true} state={{ from: location }} />
  );
};

export default ProfileScreen;
