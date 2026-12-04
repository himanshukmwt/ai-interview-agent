import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { login } from "../services/api.js";
import { useDispatch } from "react-redux";
import { setCredentials } from "../redux/userSlice.js";
import GoogleLoginButton from "../components/GoogleLoginButton";

function Login({ isModel = false, onSwitchToRegister, onForgotPassword, onClose }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [message, setMessage] = useState({ text: "", type: "" });
  const [loading, setLoading] = useState(false);

  function handleChange(e) {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  }
  async function handleSubmit(e) {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      return setMessage({ text: "Both fields are required", type: "error" });
    }
    try {
      setLoading(true);
      const res = await login(formData);
      const accessToken = res.data.accessToken || res.data.token;
      const userData = res.data.user || {
        name: res.data.name,
        email: res.data.email,
      };
      dispatch(setCredentials({ userData, accessToken }));
      setMessage({ text: res.data.message, type: "success" });
      setTimeout(() => {
        setMessage({ text: "", type: "" });
        if (onClose) {
          onClose();
        } else {
          navigate(location.state?.from || "/", { replace: true });
        }
      }, 1000);
    } catch (message) {
      setMessage({
        text: message.response?.data?.message || "Something went wrong...",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  }
  return (
    <div
      className={`w-full ${isModel ? "py-4" : "min-h-screen bg-gray-100 flex items-center justify-center px-4"}`}
    >
      <div className="bg-white rounded-xl shadow-md w-full max-w-md p-8">
        <h2 className="text-2xl font-semibold text-center text-gray-800 mb-6">
          Login
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-600 mb-1">Email</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="your@gmail.com"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">Password</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter password"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-indigo-500"
            />
          </div>

          {message.text && (
            <div
              className={`text-sm text-center px-4 py-2 rounded-lg ${message.type === "success" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition disabled:opacity-50 cursor-pointer"
          >
            {loading ? "Loging..." : "Login"}
          </button>
        </form>

          <div className="my-4 flex items-center">
            <div className="flex-1 border-t"></div>
            <span className="px-3 text-gray-500">OR</span>
            <div className="flex-1 border-t"></div>
          </div>

          <GoogleLoginButton />

        <div className="mt-4 text-center text-sm text-gray-500 space-y-2">
          <div>
            <span
              onClick={() =>
                onForgotPassword ? onForgotPassword() : navigate("/forgot-password")
              }
              className="text-indigo-600 cursor-pointer hover:underline"
            >
              Forgot Password?
            </span>
          </div>
          <div>
            Don't have an account?{" "}
            <span
              onClick={() =>
                onSwitchToRegister ? onSwitchToRegister() : navigate("/register")
              }
              className="text-indigo-600 cursor-pointer hover:underline"
            >
              Register
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
export default Login;
