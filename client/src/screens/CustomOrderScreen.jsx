import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError, formatUi } from "../i18n/ui";
import {
  Alert, AlertDescription, AlertIcon, AlertTitle, Box, Button, Container, FormControl,
  FormErrorMessage, FormHelperText, FormLabel, Heading, Input, SimpleGrid, Stack, Text, Textarea,
} from "@chakra-ui/react";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { customOrderError, emptyCustomOrder, formatFileSize, validateCustomOrder } from "../utils/customOrders";

const CustomOrderScreen = () => {
  const { messages: { ui }, locale } = useLocale();
  const [form, setForm] = useState({ ...emptyCustomOrder });
  const [file, setFile] = useState(null);
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState(false);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const submittingRef = useRef(false);
  const fileInputRef = useRef(null);
  const feedbackRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    setConfigError(false);
    axios.get("/api/custom-orders/config", { signal: controller.signal }).then(({ data }) => {
      if (!Number.isSafeInteger(data.maxFileSizeBytes) || data.maxFileSizeBytes < 1 || !Array.isArray(data.supportedExtensions)) throw new Error("Invalid upload configuration");
      setConfig(data);
    }).catch(() => { if (!controller.signal.aborted) setConfigError(true); });
    return () => controller.abort();
  }, [configAttempt]);

  useEffect(() => {
    if (error || result) feedbackRef.current?.focus();
  }, [error, result]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    const validationErrors = validateCustomOrder(form, file, config);
    setErrors(validationErrors);
    setError("");
    if (Object.keys(validationErrors).length) {
      event.currentTarget.querySelector(`[name="${Object.keys(validationErrors)[0]}"]`)?.focus();
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (value.trim()) body.append(key, value.trim());
    });
    if (file) body.append("modelFile", file);
    try {
      const { data } = await axios.post("/api/custom-orders", body);
      setResult(data);
    } catch (requestError) {
      setError(customOrderError(requestError, "A kérés elküldését nem sikerült megerősíteni. Kérjük, próbáld újra később."));
      const fieldErrors = requestError.response?.data?.errors;
      if (fieldErrors && typeof fieldErrors === "object") {
        setErrors(Object.fromEntries(Object.entries(fieldErrors).filter(([, value]) => typeof value === "string")));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Container maxW="3xl" py={{ base: 8, md: 12 }} minH="80vh">
      <Heading size="lg" mb="3">{ui.customOrder}</Heading>
      <Text mb="8">{ui.tellUsWhatYouWouldLikeTo}</Text>
      {result ? (
        <Stack spacing="6">
          <Alert status="success" alignItems="flex-start" ref={feedbackRef} tabIndex={-1}>
            <AlertIcon />
            <Box>
              <AlertTitle>{ui.yourRequestHasBeenReceived}</AlertTitle>
              <AlertDescription>{ui.requestId} <Text as="strong" wordBreak="break-all">{result._id}</Text><br />{ui.keepThisIdWeWillContactYou}</AlertDescription>
            </Box>
          </Alert>
          <Button alignSelf="start" variant="outline" colorScheme="purple" onClick={() => {
            setResult(null); setForm({ ...emptyCustomOrder }); setFile(null); setErrors({});
          }}>{ui.startANewRequest}</Button>
        </Stack>
      ) : (
        <Stack as="form" noValidate onSubmit={submit} spacing="6">
          {error && <Alert status="error" ref={feedbackRef} tabIndex={-1}><AlertIcon /><AlertDescription>{localizeUiError(error, ui, ui.weCouldNotConfirmSubmissionPleaseTry)}</AlertDescription></Alert>}
          <Box as="fieldset" disabled={submitting} border="0" p="0" m="0" minW="0">
            <Stack spacing="6">
              <Heading as="h2" size="md">{ui.contactDetails}</Heading>
              <FormControl isRequired isInvalid={Boolean(errors.customerName)}>
                <FormLabel htmlFor="customerName">{ui.name}</FormLabel>
                <Input id="customerName" name="customerName" autoComplete="name" maxLength={120} value={form.customerName} onChange={updateField} focusBorderColor="purple.500" />
                <FormErrorMessage>{errors.customerName && localizeUiError(errors.customerName, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
              </FormControl>
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing="6">
                <FormControl isRequired isInvalid={Boolean(errors.customerEmail)}>
                  <FormLabel htmlFor="customerEmail">{ui.emailAddress}</FormLabel>
                  <Input id="customerEmail" name="customerEmail" type="email" autoComplete="email" maxLength={254} value={form.customerEmail} onChange={updateField} focusBorderColor="purple.500" />
                  <FormErrorMessage>{errors.customerEmail && localizeUiError(errors.customerEmail, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
                </FormControl>
                <FormControl isRequired isInvalid={Boolean(errors.customerPhone)}>
                  <FormLabel htmlFor="customerPhone">{ui.phoneNumber}</FormLabel>
                  <Input id="customerPhone" name="customerPhone" type="tel" autoComplete="tel" placeholder="+36 30 123 4567" maxLength={40} value={form.customerPhone} onChange={updateField} focusBorderColor="purple.500" />
                  <FormErrorMessage>{errors.customerPhone && localizeUiError(errors.customerPhone, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
                </FormControl>
              </SimpleGrid>
              <Heading as="h2" size="md" pt="2">{ui.printDetails}</Heading>
              <Text>{ui.provideADescriptionOrAModelFile}</Text>
              <FormControl isInvalid={Boolean(errors.description)}>
                <FormLabel htmlFor="description">{ui.projectDescription}</FormLabel>
                <Textarea id="description" name="description" rows={6} maxLength={10000} placeholder={ui.whatWouldYouLikeToPrintAnd} value={form.description} onChange={updateField} focusBorderColor="purple.500" />
                <FormErrorMessage>{errors.description && localizeUiError(errors.description, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
              </FormControl>
              {configError && <Alert status="warning" alignItems="flex-start"><AlertIcon /><Box><Text>{ui.uploadSettingsCouldNotBeLoadedYou}</Text><Button size="sm" mt="2" onClick={() => setConfigAttempt((current) => current + 1)}>{ui.reloadSettings}</Button></Box></Alert>}
              <FormControl isInvalid={Boolean(errors.modelFile)} isDisabled={!config}>
                <FormLabel htmlFor="modelFile">{ui.text3dModelFile}</FormLabel>
                <Input id="modelFile" name="modelFile" type="file" ref={fileInputRef} accept={(config?.supportedExtensions || [".stl", ".obj", ".step", ".stp"]).join(",")} p="1" h="auto" onChange={(event) => {
                  setFile(event.target.files?.[0] || null);
                  setErrors((current) => ({ ...current, modelFile: undefined, description: undefined }));
                }} />
                <FormHelperText>{config ? formatUi(ui.typesUpToSizeOneFileAllowed, {types: config.supportedExtensions.join(", ").toUpperCase(), size: formatFileSize(config.maxFileSizeBytes, locale)}) : configError ? ui.uploadIsCurrentlyUnavailable : ui.loadingUploadSettings}</FormHelperText>
                <FormErrorMessage>{errors.modelFile && localizeUiError(errors.modelFile, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
                {file && <Button size="sm" variant="ghost" mt="2" onClick={() => { setFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; setErrors((current) => ({ ...current, modelFile: undefined })); }}>{ui.removeAttachment}</Button>}
              </FormControl>
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing="6">
                <FormControl isInvalid={Boolean(errors.material)}>
                  <FormLabel htmlFor="material">{ui.materialOptional}</FormLabel>
                  <Input id="material" name="material" maxLength={120} placeholder={ui.eGPlaPetgAbs} value={form.material} onChange={updateField} focusBorderColor="purple.500" />
                  <FormErrorMessage>{errors.material && localizeUiError(errors.material, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
                </FormControl>
                <FormControl isInvalid={Boolean(errors.dimensions)}>
                  <FormLabel htmlFor="dimensions">{ui.dimensionsOptional}</FormLabel>
                  <Input id="dimensions" name="dimensions" maxLength={200} placeholder={ui.eG1005025Mm} value={form.dimensions} onChange={updateField} focusBorderColor="purple.500" />
                  <FormErrorMessage>{errors.dimensions && localizeUiError(errors.dimensions, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
                </FormControl>
              </SimpleGrid>
              <FormControl isInvalid={Boolean(errors.quantity)} maxW="xs">
                <FormLabel htmlFor="quantity">{ui.quantityOptional}</FormLabel>
                <Input id="quantity" name="quantity" type="number" min={1} max={10000} step={1} value={form.quantity} onChange={updateField} focusBorderColor="purple.500" />
                <FormErrorMessage>{errors.quantity && localizeUiError(errors.quantity, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
              </FormControl>
              <Text fontSize="sm">{ui.weWillPrepareAPersonalisedQuoteAfter}</Text>
              <Button colorScheme="purple" size="lg" type="submit" isLoading={submitting} loadingText={ui.submittingRequest}>{ui.submitRequest}</Button>
            </Stack>
          </Box>
        </Stack>
      )}
    </Container>
  );
};

export default CustomOrderScreen;
