import axios from "axios";
import { clearAuth, setCredentials } from "../redux/userSlice";

let store;
export const injectStore = (_store) => {
  store = _store;
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

const AUTH_SKIP_URLS = [
  "/auth/login",
  "/auth/register",
  "/auth/verify-signup-otp",
  "/auth/refresh",
  "/auth/logout",
  "/auth/google",
  "/auth/forgot-password",
  "/auth/verify-otp",
  "/auth/reset-password",
];

let refreshPromise = null;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

const performRefresh = () => {
  if (!refreshPromise) {
    refreshPromise = api
      .post("/auth/refresh")
      .then((res) => {
        const newAccessToken = res.data.accessToken || res.data.token;
        store?.dispatch(
          setCredentials({
            userData: res.data.user,
            accessToken: newAccessToken,
          })
        );
        processQueue(null, newAccessToken);
        return res;
      })
      .catch((err) => {
        processQueue(err, null);
        store?.dispatch(clearAuth());
        throw err;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

api.interceptors.request.use(
  (config) => {
    const token = store?.getState()?.user?.accessToken;

    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || "";
    const shouldSkipRefresh = AUTH_SKIP_URLS.some((path) =>
      requestUrl.includes(path)
    );

    if (status === 401 && originalRequest && !originalRequest._retry && !shouldSkipRefresh) {
      originalRequest._retry = true;

      if (refreshPromise) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return api(originalRequest);
        });
      }

      const res = await performRefresh();
      const newAccessToken = res.data.accessToken || res.data.token;
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    }

    return Promise.reject(error);
  }
);

export const register=(data)=> api.post("/auth/register",data);
export const login=(data)=>api.post("/auth/login",data);
export const refreshToken=()=>performRefresh();
export const logout=()=>api.post("/auth/logout");
export const googleLogin=(data)=>api.post("/auth/google",data);
export const forgotPassword=(data)=>api.post("/auth/forgot-password",data);
export const verifyOtp=(data)=>api.post("/auth/verify-otp",data);
export const verifySignupOtp=(data)=>api.post("/auth/verify-signup-otp",data);
export const resetPassword=(data)=>api.post("/auth/reset-password",data);

export const currentUser=()=>api.get("/user/current-user");
export const resumeUPLOAD=(data)=>api.post("/interview/resume",data);
export const startInterview=(data)=>api.post("/interview/generate-questions",data);


export const submitAns=(data)=>api.post("/interview/submit-answer",data);
export const finishInterview=(data)=>api.post("/interview/finish",data);
export const getMyInterviews=()=>api.get("/interview/get-interview");
export const getInterviewReport=(id)=>api.get(`/interview/report/${id}`);
export const generateFollowUp = (data) =>api.post("/interview/follow-up", data);

export const getDashboard=()=>api.get("/dashboard");

// export const transcribeAudio = (audioBlob) => {
//   const formData = new FormData();
//   formData.append("audio", audioBlob, "recording.webm");
//   return api.post("/transcribe", formData, {
//     headers: { "Content-Type": "multipart/form-data" },
//   });
// };


export default api;