import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import { FormControl, FormErrorMessage, FormLabel } from "@chakra-ui/form-control";
import { Input, InputRightElement, Button, InputGroup } from "@chakra-ui/react";
import { Field, useField } from "formik";
import { useState } from "react";
import { ViewIcon, ViewOffIcon } from "@chakra-ui/icons";

const PasswordTextField = ({ label, type, name, placeholder }) => {
  const { messages: { ui } } = useLocale();
  const [showPassword, setShowPassword] = useState(false);
  const [field, meta] = useField({ type, name, placeholder });

  return (
    <FormControl isInvalid={meta.error && meta.touched} mb="6">
      <FormLabel noOfLines={1}>{label}</FormLabel>
      <InputGroup>
        <Field
          as={Input}
          {...field}
          type={showPassword ? "text" : type}
          name={name}
          placeholder={placeholder}
        />
        <InputRightElement h="full">
          <Button variant="ghost" aria-label={showPassword ? ui.hidePassword : ui.showPassword} onClick={() => setShowPassword((showPassword) => !showPassword)}>
            {showPassword ? <ViewIcon /> : <ViewOffIcon />}
          </Button>
        </InputRightElement>
      </InputGroup>

      <FormErrorMessage>{meta.error && localizeUiError(meta.error, ui, ui.checkTheHighlightedField)}</FormErrorMessage>
    </FormControl>
  );
};

export default PasswordTextField;
