import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/form-control";
import { Input } from "@chakra-ui/input";
import { Field, useField } from "formik";

const TextField = ({ label, type, name, placeholder, autoComplete, inputMode }) => {
  const { messages: { ui } } = useLocale();
  const [field, meta] = useField({ type, name, placeholder });
  return (
    <FormControl isInvalid={meta.error && meta.touched} mb={6}>
      <FormLabel noOfLines={1}>{label}</FormLabel>
      <Field as={Input} autoComplete={autoComplete} inputMode={inputMode} {...field} type={type} name={name} placeholder={placeholder} />
      <FormErrorMessage>{meta.error && localizeUiError(meta.error, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
    </FormControl>
  );
};

export default TextField;
