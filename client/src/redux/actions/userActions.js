import axios from "axios";
import {
  setLoading,
  setError,
  userLogin,
  userLogout,
  updateUserProfile,
  resetUpdate,
  setUserOrders,
} from "../slices/user";

export const login = (email, password, code) => async (dispatch) => {
  dispatch(setLoading(true));
  try {
    const config = {
      headers: {
        "Content-Type": "application/json",
      },
    };
    const { data } = await axios.post("/api/users/login", { email, password, code }, config);
    dispatch(userLogin(data));
    localStorage.setItem("userInfo", JSON.stringify(data));
  } catch (error) {
    dispatch(
      setError(
        error.response && error.response.data
          ? error.response.data.message || error.message
          : "An unexpected error has occured. Please try again later"
      )
    );
  }
};

export const logout = (all = false) => async (dispatch, getState) => {
  const account = getState().user.userInfo;
  if (!account) return true;
  try {
    await axios.post(all ? "/api/users/logout-all" : "/api/users/logout", {}, {
      headers: { Authorization: `Bearer ${account.token}` }, timeout: 10000,
    });
    return true;
  } catch {
    return false;
  } finally {
    if (getState().user.userInfo?._id === account._id) {
      localStorage.removeItem("userInfo");
      dispatch(userLogout());
    }
  }
};

export const register = (name, email, password) => async (dispatch) => {
  dispatch(setLoading(true));
  try {
    const config = {
      headers: {
        "Content-Type": "application/json",
      },
    };
    const { data } = await axios.post("/api/users/register", { name, email, password }, config);
    dispatch(userLogin(data));
    localStorage.setItem("userInfo", JSON.stringify(data));
  } catch (error) {
    dispatch(
      setError(
        error.response && error.response.data
          ? error.response.data.message || error.message
          : "An unexpected error has occured. Please try again later"
      )
    );
  }
};

export const updateProfile = (id, name, email, password, currentPassword) => async (dispatch, getState) => {
  const {
    user: { userInfo },
  } = getState();
  try {
    const config = {
      headers: {
        authorization: `Bearer ${userInfo.token}`,
        "Content-Type": "application/json",
      },
    };
    const { data } = await axios.put(`/api/users/profile/${id}`, { name, email, currentPassword, ...(password ? { password } : {}) }, config);
    const current = getState().user.userInfo;
    if (!current || current._id !== userInfo._id) return;
    if (data.signedOut) {
      localStorage.removeItem("userInfo");
      dispatch(userLogout());
      return;
    }
    const updated = { ...current, ...data };
    localStorage.setItem("userInfo", JSON.stringify(updated));
    dispatch(updateUserProfile(updated));
  } catch (error) {
    dispatch(
      setError(
        error.response && error.response.data
          ? error.response.data.message || error.message
          : "An unexpected error has occured. Please try again later"
      )
    );
  }
};

export const resetUpdateSuccess = () => async (dispatch) => {
  dispatch(resetUpdate());
};

export const getUserOrders = () => async (dispatch, getState) => {
  dispatch(setLoading(true));
  const { userInfo } = getState().user;
  try {
    const { data } = await axios.get(`/api/users/${userInfo._id}`, {
      headers: { Authorization: `Bearer ${userInfo.token}` },
    });
    if (getState().user.userInfo?._id === userInfo._id) dispatch(setUserOrders(data));
  } catch (error) {
    dispatch(setError(error.response?.data?.message || error.response?.data || error.message));
  }
};
