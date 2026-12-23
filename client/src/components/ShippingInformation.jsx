import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import { Alert, AlertIcon, Box, Button, Flex, FormControl, FormHelperText, FormLabel, Heading, Input, Radio, RadioGroup, Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectShippingMethod } from "../redux/actions/cartAction";
import { setShippingAdress, getShippingAddressError } from "../redux/actions/orderAction";
import { setFoxpostDetails } from "../redux/slices/order";
import { normalizeRecipientPhone, readShippingDraft, shippingDraftKey } from "../utils/shipping";
import FoxpostLockerPicker from "./FoxpostLockerPicker";

const ShippingInformation = ({ lockedCheckout, recoveryId }) => {
  const { messages: { ui } } = useLocale();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.userInfo);
  const selectedMethod = useSelector((state) => state.cart.shippingMethod);
  const [draft] = useState(() => readShippingDraft(user._id));
  const [address, setAddress] = useState(() => {
    const saved = draft.shippingAddress;
    if (typeof saved?.country === "string" && saved.country.trim().toUpperCase() === "HU" &&
        ["address", "postalCode", "city"].every((field) => typeof saved[field] === "string")) {
      return { address: saved.address, postalCode: saved.postalCode, city: saved.city, country: "HU" };
    }
    return { address: "", postalCode: "", city: "", country: "HU" };
  });
  const [phone, setPhone] = useState(draft.recipientPhone || "");
  const [locker, setLocker] = useState(draft.foxpostLocker || null);
  const [lockers, setLockers] = useState(null);
  const [listError, setListError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const shippingMethod = lockedCheckout?.shippingMethod || lockedCheckout?.quote?.shippingMethod || lockedCheckout?.payload?.shippingMethod || selectedMethod;
  const displayedAddress = lockedCheckout?.shippingAddress || lockedCheckout?.payload?.shippingAddress || address;
  const lockedLockerId = lockedCheckout?.foxpostLockerId || lockedCheckout?.payload?.foxpostLockerId;
  const displayedLocker = lockedCheckout ? lockedCheckout.foxpostLocker || (locker?.place_id === String(lockedLockerId) ? locker : null) : locker;
  const displayedPhone = lockedCheckout?.recipientPhone || lockedCheckout?.payload?.recipientPhone || phone;

  useEffect(() => {
    dispatch(selectShippingMethod(["standard", "express", "foxpost"].includes(draft.shippingMethod) ? draft.shippingMethod : "standard"));
  }, [draft, dispatch]);

  useEffect(() => {
    if (lockedCheckout || shippingMethod !== "foxpost") return;
    const controller = new AbortController();
    let mounted = true;
    setLockers(null);
    setListError("");
    dispatch(setFoxpostDetails({ foxpostListReady: false }));
    (async () => {
      try {
        const response = await fetch("/api/shipping/foxpost/lockers", { signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.lockers)) throw new Error(data.message || "Az automatalista nem tölthető be.");
        if (mounted) setLockers(data.lockers);
      } catch (error) {
        if (mounted) setListError(error.message || "Az automatalista nem tölthető be.");
      }
    })();
    return () => { mounted = false; controller.abort(); };
  }, [shippingMethod, lockedCheckout, retry, dispatch, recoveryId]);

  useEffect(() => {
    if (lockedCheckout) return;
    const officialLocker = lockers?.find((point) => point.place_id === locker?.place_id);
    dispatch(setShippingAdress(address));
    dispatch(setFoxpostDetails({ recipientPhone: phone, foxpostLocker: officialLocker || locker, foxpostListReady: Boolean(officialLocker) }));
    const complete = shippingMethod === "foxpost" ? officialLocker && normalizeRecipientPhone(phone) :
      address.address.trim().length >= 2 && address.city.trim().length >= 2 &&
      address.country === "HU" && /^\d{4}$/.test(address.postalCode.trim());
    dispatch(getShippingAddressError(complete ? null : shippingMethod === "foxpost" ? "Válassz elérhető automatát és adj meg magyar mobiltelefonszámot." : "Please complete the shipping address."));
    localStorage.setItem(shippingDraftKey(user._id), JSON.stringify({ shippingMethod, shippingAddress: address, recipientPhone: phone, foxpostLocker: officialLocker || locker }));
  }, [address, phone, locker, lockers, shippingMethod, dispatch, lockedCheckout, user._id]);

  const update = (event) => setAddress((current) => ({ ...current, [event.target.name]: event.target.value }));
  return <Stack spacing="8">
    {lockedCheckout && <Text>{ui.thePreparedPaymentUsesTheseSavedShipping}</Text>}
    <Box>
      <Heading fontSize="2xl" mb="5">{ui.shippingMethod}</Heading>
      <Text mb="3" fontSize="sm">{ui.domesticOnly}</Text>
      <RadioGroup value={shippingMethod} isDisabled={Boolean(lockedCheckout)} onChange={(value) => { setPickerOpen(false); dispatch(selectShippingMethod(value)); }}>
        <Stack direction={{ base: "column", xl: "row" }} spacing="6">
          <Radio value="standard" colorScheme="purple"><Text fontWeight="bold">{ui.standard1490Ft}</Text><Text fontSize="sm">{ui.freeOnProductTotalsOfHuf10}</Text></Radio>
          <Radio value="express" colorScheme="purple"><Text fontWeight="bold">{ui.express3990Ft}</Text><Text fontSize="sm">{ui.dispatchedWithin24Hours}</Text></Radio>
          <Radio value="foxpost" colorScheme="purple"><Text fontWeight="bold">{ui.foxpostParcelLocker}</Text><Text fontSize="sm">{ui.huf1490FreeOnProductTotals}</Text></Radio>
        </Stack>
      </RadioGroup>
    </Box>
    {shippingMethod === "foxpost" ? <Stack spacing="5">
      <Box><Text fontWeight="bold">{ui.recipient} {lockedCheckout?.recipientName || user.name}</Text><Text>{ui.email2} {lockedCheckout?.recipientEmail || user.email}</Text></Box>
      <FormControl isRequired isDisabled={Boolean(lockedCheckout)} isInvalid={Boolean(displayedPhone) && !normalizeRecipientPhone(displayedPhone)}>
        <FormLabel>{ui.hungarianMobileNumber}</FormLabel>
        <Input name="recipientPhone" type="tel" autoComplete="tel" value={displayedPhone} onChange={(event) => setPhone(event.target.value)} placeholder="+36 30 123 4567" />
        <FormHelperText>{ui.collectionNotificationsAreSentToThisNumber}</FormHelperText>
        {Boolean(displayedPhone) && !normalizeRecipientPhone(displayedPhone) && <Text color="red.500">{ui.enterAValidHungarianMobileNumber}</Text>}
      </FormControl>
      {displayedLocker && <Box borderWidth="1px" rounded="md" p="4"><Text fontWeight="bold">{displayedLocker.name}</Text><Text>{displayedLocker.address}</Text></Box>}
      {lockedCheckout && !displayedLocker && <Text>{ui.savedLockerId} {lockedCheckout.foxpostLockerId || lockedCheckout.payload?.foxpostLockerId}</Text>}
      {!lockedCheckout && <>
        {listError && <Alert status="error"><AlertIcon />{localizeUiError(listError, ui, ui.theLockerListCouldNotBeLoaded)}</Alert>}
        {listError && <Button onClick={() => setRetry((value) => value + 1)}>{ui.reloadLockerList}</Button>}
        {lockers && locker && !lockers.some((point) => point.place_id === locker.place_id) && <Alert status="warning"><AlertIcon />{ui.thePreviousLockerIsNotCurrentlyAvailable}</Alert>}
        <Button colorScheme="purple" isDisabled={!lockers} isLoading={!lockers && !listError} onClick={() => setPickerOpen(true)}>{locker ? ui.chooseADifferentLocker : ui.chooseALocker}</Button>
        <FoxpostLockerPicker isOpen={pickerOpen} onClose={() => setPickerOpen(false)} lockers={lockers || []} onSelect={(point) => { setLocker(point); setPickerOpen(false); }} />
      </>}
    </Stack> : <>
      <FormControl isRequired isDisabled={Boolean(lockedCheckout)}><FormLabel>{ui.streetAddress}</FormLabel><Input name="address" value={displayedAddress.address} onChange={update} placeholder={ui.streetAndHouseNumber} focusBorderColor="purple.500" /></FormControl>
      <Flex gap="4" direction={{ base: "column", sm: "row" }}>
        <FormControl isRequired isDisabled={Boolean(lockedCheckout)}><FormLabel>{ui.postalCode}</FormLabel><Input name="postalCode" value={displayedAddress.postalCode} onChange={update} placeholder={ui.postalCode} focusBorderColor="purple.500" /></FormControl>
        <FormControl isRequired isDisabled={Boolean(lockedCheckout)}><FormLabel>{ui.city}</FormLabel><Input name="city" value={displayedAddress.city} onChange={update} placeholder={ui.city} focusBorderColor="purple.500" /></FormControl>
      </Flex>
      <FormControl isRequired isDisabled={Boolean(lockedCheckout)}><FormLabel>{ui.country}</FormLabel><Input name="country" isReadOnly value={displayedAddress.country} placeholder={ui.countryCodeHu} maxLength={2} focusBorderColor="purple.500" /></FormControl>
    </>}
  </Stack>;
};
export default ShippingInformation;
