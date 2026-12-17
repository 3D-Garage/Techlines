import { createSlice } from "@reduxjs/toolkit";

export function storedUser() {
  try {
    const value = JSON.parse(localStorage.getItem("userInfo"));
    if (value?.token && Number.isFinite(value.expiresAt) && value.expiresAt > Date.now()) return value;
    localStorage.removeItem("userInfo");
  } catch {
    // Invalid browser state must never grant a session.
  }
  return null;
}

export const initialState = {
  loading: false,
  error: null,
  userInfo: storedUser(),
  updateSuccess: false,
  orders: [],
};

export const userSlice = createSlice({
  name: "user",
  initialState,
  reducers: {
    setLoading: (state) => {
      state.loading = true;
    },
    sessionRenewed: (state, { payload }) => {
      if (state.userInfo?._id === payload._id) state.userInfo = payload;
    },
    userLogin: (state, { payload }) => {
      state.userInfo = payload;
      state.error = null;
      state.loading = false;
    },
    userLogout: (state) => {
      state.loading = false;
      state.error = null;
      state.userInfo = null;
      state.orders = [];
      state.updateSuccess = false;
    },
    setError: (state, { payload }) => {
      state.error = payload;
      state.loading = false;
    },
    updateUserProfile: (state, { payload }) => {
      state.userInfo = payload;
      state.updateSuccess = true;
      state.loading = false;
      state.error = null;
    },
    resetUpdate: (state) => {
      state.updateSuccess = false;
    },
    setUserOrders: (state, { payload }) => {
      state.orders = payload;
      state.loading = false;
      state.error = null;
    },
  },
});

export const { setError, setLoading, sessionRenewed, userLogin, userLogout, updateUserProfile, resetUpdate, setUserOrders } =
  userSlice.actions;
export default userSlice.reducer;

export const userSelector = (state) => state.user;
