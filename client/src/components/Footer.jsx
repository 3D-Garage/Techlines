import {
  Button,
  ButtonGroup,
  Container,
  Divider,
  IconButton,
  Input,
  Stack,
  Text,
  Box,
  useColorModeValue,
  Flex,
} from "@chakra-ui/react";
import { FaGithub, FaTwitter, FaFacebook } from "react-icons/fa";

import { useLocale } from "../i18n/LocaleProvider";

const Footer = () => {
  const { messages: { footer } } = useLocale();
  return (
    <Box w={"100%"} bg={useColorModeValue("gray.100", "gray.900")}>
      <Container as="footer" role="contentinfo" maxW={"7xl"}>
        <Stack
          spacing="8"
          direction={{ base: "column", md: "row" }}
          justify="space-between"
          py={{ base: "12", md: "16" }}
        >
          <Stack spacing={{ base: "6", md: "8" }} align="start">
            <Flex alignItems={"center"}>
              <img
                width={"24px"}
                height={"24px"}
                src={require("../logo/3d-printer24_24.png")}
                alt=""
              ></img>
              <Text fontSize={"2xl"} fontWeight={"extrabold"} paddingLeft={"1"}>
                3D Garage
              </Text>
            </Flex>
            <Text color="muted">{footer.tagline}</Text>
          </Stack>
          <Stack
            direction={{ base: "column-reverse", md: "column", lg: "row" }}
            spacing={{ base: "12", md: "8" }}
          >
            <Stack direction={{ base: "column", sm: "row" }} spacing="8">
              <Stack spacing="4" minW="0" flex="1">
                <Text fontSize="sm" fontWeight="semibold" color="subtle">
                  {footer.product}
                </Text>
                <Stack spacing="3" shouldWrapChildren>
                  <Button variant="link">{footer.howItWorks}</Button>
                  <Button variant="link">{footer.pricing}</Button>
                  <Button variant="link">{footer.useCases}</Button>
                </Stack>
              </Stack>
              <Stack spacing="4" minW="0" flex="1">
                <Text fontSize="sm" fontWeight="semibold" color="subtle">
                  {footer.legal}
                </Text>
                <Stack spacing="3" shouldWrapChildren>
                  <Button variant="link">{footer.privacy}</Button>
                  <Button variant="link">{footer.terms}</Button>
                  <Button variant="link">{footer.license}</Button>
                </Stack>
              </Stack>
            </Stack>
            <Stack spacing="4">
              <Text fontSize="sm" fontWeight="semibold" color="subtle">
                {footer.stayUpToDate}
              </Text>
              <Stack spacing="4" direction={{ base: "column", sm: "row" }} maxW={{ lg: "360px" }}>
                <Input aria-label={footer.email} placeholder={footer.emailPlaceholder} type="email" required />
                <Button variant="primary" type="submit" flexShrink={0}>
                  {footer.subscribe}
                </Button>
              </Stack>
            </Stack>
          </Stack>
        </Stack>
        <Divider />
        <Stack
          pt="8"
          pb="12"
          justify="space-between"
          direction={{ base: "column-reverse", md: "row" }}
          align="center"
        >
          <Text fontSize="sm" color="subtle">
            &copy; {new Date().getFullYear()} 3D Garage, Inc. {footer.rights}
          </Text>
          <ButtonGroup variant="ghost">
            <IconButton
              as="a"
              href="https://www.facebook.com/profile.php?id=100091643496878"
              aria-label="Facebook"
              target="_blank"
              rel="noopener noreferrer"
              icon={<FaFacebook fontSize="1.25rem" />}
            />
            <IconButton as="a" href="#" aria-label="GitHub" icon={<FaGithub fontSize="1.25rem" />} />
            <IconButton as="a" href="#" aria-label="Twitter" icon={<FaTwitter fontSize="1.25rem" />} />
          </ButtonGroup>
        </Stack>
      </Container>
    </Box>
  );
};

export default Footer;
