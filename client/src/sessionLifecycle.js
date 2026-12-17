import axios from "axios";
import { storedUser, sessionRenewed, userLogout } from "./redux/slices/user";

// No long-lived refresh credential. Only recent user input renews a live session.
export function installSessionLifecycle(store) {
  const current = () => store.getState().user.userInfo;
  const clear = token => {
    if (!token || current()?.token !== token) return;
    if (storedUser()?.token === token) localStorage.removeItem("userInfo");
    store.dispatch(userLogout());
  };
  const reject = authorization => {
    if (authorization === "Bearer " + current()?.token) clear(current()?.token);
  };
  axios.interceptors.response.use(undefined, error => {
    if (error.response?.status === 401) {
      const headers = error.config?.headers;
      reject(headers?.Authorization || headers?.authorization);
    }
    return Promise.reject(error);
  });
  const request = window.fetch.bind(window);
  window.fetch = async (input, options) => {
    const response = await request(input, options);
    if (response.status === 401 && response.url.startsWith(window.location.origin + "/api/")) {
      reject(new Headers(options?.headers || input.headers).get("authorization"));
    }
    return response;
  };

  function synchronize() {
    const account = storedUser();
    if (!account) {
      if (current()) store.dispatch(userLogout());
    } else if (account._id !== current()?._id) {
      window.location.reload();
    } else if (account.token !== current().token) {
      store.dispatch(sessionRenewed(account));
    }
  }
  window.addEventListener("storage", event => {
    if (!event.key || event.key === "userInfo") synchronize();
  });
  window.addEventListener("pageshow", synchronize);

  let busy = false;
  let nextAttempt = 0;
  async function renew() {
    const account = current();
    if (!account || storedUser()?.token !== account.token) return synchronize();
    if (account.expiresAt - Date.now() > 5 * 60000) return;
    try {
      const { data } = await axios.post("/api/users/refresh", {}, {
        headers: { Authorization: "Bearer " + account.token }, timeout: 10000,
      });
      if (storedUser()?.token === account.token && current()?.token === account.token) {
        localStorage.setItem("userInfo", JSON.stringify(data));
        store.dispatch(sessionRenewed(data));
      }
    } catch {
      // A 401 clears state through the interceptor. Transient errors never extend expiry.
    }
  }
  async function activity() {
    if (!current() || busy || Date.now() < nextAttempt) return;
    busy = true;
    nextAttempt = Date.now() + 15000;
    try {
      if (navigator.locks) await navigator.locks.request("techlines-session", renew);
      else await renew();
    } finally { busy = false; }
  }
  for (const event of ["pointerdown", "keydown", "scroll"]) {
    window.addEventListener(event, activity, { passive: true });
  }
  setInterval(() => {
    if (current()?.expiresAt <= Date.now()) synchronize();
  }, 1000);
}
