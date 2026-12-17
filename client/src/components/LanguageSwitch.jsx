import { Button, ButtonGroup } from "@chakra-ui/react";
import { useLocale } from "../i18n/LocaleProvider";

export default function LanguageSwitch(props) {
  const { language, messages: { nav }, changeLanguage } = useLocale();

  return (
    <ButtonGroup size="sm" isAttached role="group" aria-label={nav.language} {...props}>
      {["hu", "en"].map((code) => (
        <Button
          key={code}
          type="button"
          lang={code}
          aria-label={nav[code]}
          aria-pressed={language === code}
          variant={language === code ? "solid" : "outline"}
          colorScheme={language === code ? "purple" : "gray"}
          onClick={() => changeLanguage(code)}
        >
          {code.toUpperCase()}
        </Button>
      ))}
    </ButtonGroup>
  );
}
