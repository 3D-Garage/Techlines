import { useLocale } from "../i18n/LocaleProvider";
import { localizeUiError } from "../i18n/ui";
import { Alert, AlertIcon, Box, Button, FormControl, FormHelperText, FormLabel, Heading, Input, Stack, Text } from "@chakra-ui/react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { selectShippingMethod } from "../redux/actions/cartAction";
import { getShippingAddressError } from "../redux/actions/orderAction";
import { setFoxpostDetails } from "../redux/slices/order";
import { normalizeRecipientPhone, readShippingDraft, shippingDraftKey } from "../utils/shipping";
import FoxpostLockerPicker from "./FoxpostLockerPicker";

const ShippingInformation = ({ lockedCheckout, recoveryId }) => {
  const { messages: { ui } } = useLocale();
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.userInfo);
  const selectedMethod = useSelector((state) => state.cart.shippingMethod);
  const [draft] = useState(() => readShippingDraft(user._id));
  const [phone, setPhone] = useState(typeof draft.recipientPhone === "string" ? draft.recipientPhone : "");
  const [locker, setLocker] = useState(typeof draft.foxpostLocker?.place_id === "string" ? draft.foxpostLocker : null);
  const [lockers, setLockers] = useState(null);
  const [listError, setListError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const shippingMethod = lockedCheckout?.shippingMethod || lockedCheckout?.quote?.shippingMethod || lockedCheckout?.payload?.shippingMethod || selectedMethod;
  const displayedAddress = lockedCheckout?.shippingAddress || lockedCheckout?.payload?.shippingAddress;
  const lockedLockerId = lockedCheckout?.foxpostLockerId || lockedCheckout?.payload?.foxpostLockerId;
  const displayedLocker = lockedCheckout ? lockedCheckout.foxpostLocker || (locker?.place_id === String(lockedLockerId) ? locker : null) : locker;
  const displayedPhone = lockedCheckout?.recipientPhone || lockedCheckout?.payload?.recipientPhone || phone;

  useEffect(() => {
    dispatch(selectShippingMethod("foxpost"));
  }, [dispatch]);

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
    dispatch(setFoxpostDetails({ recipientPhone: phone, foxpostLocker: officialLocker || locker, foxpostListReady: Boolean(officialLocker) }));
    const complete = officialLocker && normalizeRecipientPhone(phone);
    dispatch(getShippingAddressError(complete ? null : "Válassz elérhető automatát és adj meg magyar mobiltelefonszámot."));
    localStorage.setItem(shippingDraftKey(user._id), JSON.stringify({ shippingMethod, recipientPhone: phone, foxpostLocker: officialLocker || locker }));
  }, [phone, locker, lockers, shippingMethod, dispatch, lockedCheckout, user._id]);

  return <Stack spacing="8">
    {lockedCheckout && <Text>{ui.thePreparedPaymentUsesTheseSavedShipping}</Text>}
    <Box>
      <Heading fontSize="2xl" mb="5">{ui.shippingMethod}</Heading>
      {shippingMethod === "foxpost" && <Box borderWidth="1px" rounded="md" p="4">
        <Text fontWeight="bold">{ui.foxpostParcelLocker}</Text>
        {!lockedCheckout && <Text fontSize="sm">{ui.huf1490FreeOnProductTotals}</Text>}
        <Text fontSize="sm">{ui.domesticOnly}</Text>
      </Box>}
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
    </Stack> : displayedAddress && <Text>{displayedAddress.address}, {displayedAddress.postalCode} {displayedAddress.city}, {displayedAddress.country}</Text>}
  </Stack>;
};
export default ShippingInformation;
