import {
  Box,
  Flex,
  HStack,
  Link,
  IconButton,
  Icon,
  Text,
  useDisclosure,
  Button,
  Stack,
  useColorModeValue,
  useColorMode,
  useToast,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  MenuDivider,
} from "@chakra-ui/react";
import { Link as ReactLink } from "react-router-dom";
import { HamburgerIcon, CloseIcon, MoonIcon, SunIcon, ChevronDownIcon } from "@chakra-ui/icons";
import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../redux/actions/userActions";
import { MdLocalShipping, MdLogout, MdOutlineAdminPanelSettings } from "react-icons/md";
import { CgProfile } from "react-icons/cg";
import { FaUser } from "react-icons/fa";
import { FiShoppingCart } from "react-icons/fi";
import { useLocale } from "../i18n/LocaleProvider";
import LanguageSwitch from "./LanguageSwitch";

const ShoppingCartIcon = () => {
  const { messages: { nav } } = useLocale();
  const cartInfo = useSelector((state) => state.cart);
  const { cart } = cartInfo;
  return (
    <Flex>
      <Text fontStyle={"italic"} as={"sub"} fontSize={"xs"}>
        {cart.length}
      </Text>
      <Icon ml={"-1"} as={FiShoppingCart} h={4} w={7} alignSelf={"center"} />
      {nav.cart}
    </Flex>
  );
};

const links = [
  { key: "products", path: "/products" },
  { key: "customOrder", path: "/custom-order" },
  { key: "cart", path: "/cart" },
];

const NavLink = ({ path, children }) => (
  <Link
    as={ReactLink}
    to={path}
    px={2}
    py={2}
    rounded={"md"}
    _hover={{
      textDecoration: "none",
      bg: useColorModeValue("gray.200", "gray.700"),
    }}
  >
    {children}
  </Link>
);

const Navbar = () => {
  const { messages: { nav, ui } } = useLocale();
  const { isOpen, onClose, onOpen } = useDisclosure();
  const { colorMode, toggleColorMode } = useColorMode();
  const [isHovering, setIsHovering] = useState(false);
  const user = useSelector((state) => state.user);
  const { userInfo } = user;
  const dispatch = useDispatch();
  const toast = useToast();

  const logoutHandler = async () => {
    const ok = await dispatch(logout());
    toast({ description: ok ? nav.loggedOut : ui.logoutFailed, status: ok ? "success" : "error", isClosable: true });
  };

  return (
    <Box bg={useColorModeValue("gray.100", "gray.900")} px={4}>
      <Flex h={16} alignItems={"center"} justifyContent={"space-between"}>
        <IconButton
          aria-label={isOpen ? nav.closeMenu : nav.openMenu}
          aria-expanded={isOpen}
          aria-controls={isOpen ? "mobile-navigation" : undefined}
          size={"md"}
          icon={isOpen ? <CloseIcon /> : <HamburgerIcon />}
          display={{ lg: "none" }}
          onClick={isOpen ? onClose : onOpen}
        ></IconButton>
        <HStack>
          <Link
            style={{ textDecoration: "none" }}
            as={ReactLink}
            to="/"
            onMouseEnter={() => setIsHovering(true)}
            onMouseLeave={() => setIsHovering(false)}
          >
            <Flex alignItems="center">
              <img
                width={"24px"}
                height={"24px"}
                src={require(`../logo/3d-printer${isHovering ? "" : "24_24"}.png`)}
                alt=""
              ></img>
              <Text paddingLeft={"1"} fontWeight={"extrabold"}>
                3D Garage
              </Text>
            </Flex>
          </Link>
          <HStack as={"nav"} aria-label={nav.navigation} spacing={4} display={{ base: "none", lg: "flex" }}>
            {links.map((link) => (
              <NavLink key={link.path} path={link.path}>
                {link.key === "cart" ? <ShoppingCartIcon /> : nav[link.key]}
              </NavLink>
            ))}
          </HStack>
        </HStack>
        <Flex align={"center"}>
          <LanguageSwitch display={{ base: "none", lg: "inline-flex" }} mr={2} />
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={colorMode === "light" ? nav.darkMode : nav.lightMode}
            icon={colorMode === "light" ? <MoonIcon /> : <SunIcon />}
            onClick={toggleColorMode}
          />
          {userInfo ? (
            <Menu>
              <MenuButton aria-label={userInfo.name} px={4} py={2} transition={"all 0.3s"} as={Button}>
                <HStack as="span" aria-hidden="true">
                  <FaUser />
                  <Text as="span" maxW={{ base: "25vw", lg: "160px" }} isTruncated>{userInfo.name}</Text>
                  <ChevronDownIcon />{" "}
                </HStack>
              </MenuButton>
              <MenuList>
                <MenuItem as={ReactLink} to={"/profile"}>
                  <CgProfile /> <Text ml={2}>{nav.profile}</Text>
                </MenuItem>
                <MenuItem as={ReactLink} to={"/your-orders"}>
                  <MdLocalShipping /> <Text ml={2}>{nav.orders}</Text>
                </MenuItem>
                {userInfo.isAdmin === true && (
                  <MenuItem as={ReactLink} to={"/admin-console"}>
                    <MdOutlineAdminPanelSettings /> <Text ml={2}>{nav.admin}</Text>
                  </MenuItem>
                )}
                <MenuDivider />
                <MenuItem onClick={logoutHandler}>
                  <MdLogout />
                  <Text ml={2}>{nav.logout}</Text>
                </MenuItem>
              </MenuList>
            </Menu>
          ) : (
            <>
              {" "}
              <Button as={ReactLink} to={"/login"} p={2} fontSize={"sm"} fontWeight={400} variant={"link"}>
                {nav.signIn}
              </Button>
              <Button
                as={ReactLink}
                to={"/registration"}
                m={2}
                display={{ base: "none", lg: "inline-flex" }}
                fontSize={"sm"}
                p={2}
                fontWeight={600}
                _hover={{ bg: "purple.400" }}
                bg={"purple.500"}
                color={"white"}
              >
                {nav.signUp}
              </Button>
            </>
          )}
        </Flex>
      </Flex>
      {isOpen ? (
        <Box pb={4} display={{ lg: "none" }}>
          <Stack as={"nav"} id="mobile-navigation" aria-label={nav.navigation} spacing={4}>
            {links.map((link) => (
              <NavLink key={link.path} path={link.path}>
                {link.key === "cart" ? <ShoppingCartIcon /> : nav[link.key]}
              </NavLink>
            ))}
            <LanguageSwitch alignSelf="flex-start" />
            {!userInfo && (
              <NavLink key={"sign up"} path={"/registration"}>
                {nav.signUp}
              </NavLink>
            )}
          </Stack>
        </Box>
      ) : null}
    </Box>
  );
};

export default Navbar;
