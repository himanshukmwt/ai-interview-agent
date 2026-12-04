// pages/VerifyOtp.jsx
import { useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { verifyOtp, verifySignupOtp } from "../services/api";

function VerifyOtp({ isModel = false, mode: propMode, email: propEmail, onSuccess, onBack }) {
  const navigate = useNavigate();
  const location = useLocation();
  const mode = propMode || location.state?.mode || "forgot-password";
  const email = propEmail || location.state?.email || "";
  const [otp, setOtp] = useState(new Array(6).fill(""));
  const [message, setmessage] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRefs = useRef([]);

  const handleChange = (value, index) => {
    const clean = value.replace(/\D/g, "");
    const newOtp = [...otp];
    newOtp[index] = clean.substring(clean.length - 1);
    setOtp(newOtp);

    if (clean && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const nextOtp = new Array(6).fill("");
    pasted.split("").forEach((char, idx) => {
      nextOtp[idx] = char;
    });
    setOtp(nextOtp);
    const focusIdx = Math.min(pasted.length, 5);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleKeyDown = (e, index) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1].focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setmessage("");
    setLoading(true);
    try {
      const otpValue = otp.join("");
      // const res = await verifyOtp({ email, otp: otpValue });
      // onSuccess(res.data.resetToken);
      if (mode === "signup") {
        await verifySignupOtp({
          email,
          otp: otpValue
        });

        if (onSuccess) {
          onSuccess();
        } else {
          navigate("/login");
        }
      } else {
        const res = await verifyOtp({
          email,
          otp: otpValue
        });

        if (onSuccess) {
          onSuccess(res.data.resetToken);
        } else {
          navigate("/reset-Password", {
            state: { resetToken: res.data.resetToken },
          });
        }
      }
    } catch (err) {
      setmessage(err.response?.data?.message || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`w-full ${isModel ? "py-4" : "min-h-screen bg-gray-100 flex items-center justify-center px-4"}`}>
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow-md w-full max-w-md p-8"
      >
        <h2 className="text-2xl font-bold mb-2">Verify OTP</h2>
        <p className="text-sm text-gray-500 mb-6">
          Enter the 6-digit code sent to{" "}
          <span className="font-medium">{email}</span>
        </p>

        <div className="flex justify-center gap-2 mb-4" onPaste={handlePaste}>
          {otp.map((digit, index) => (
            <input
              key={index}
              type="text"
              maxLength="1"
              value={digit}
              onChange={(e) => handleChange(e.target.value, index)}
              onKeyDown={(e) => handleKeyDown(e, index)}
              ref={(el) => (inputRefs.current[index] = el)}
              className="w-12 h-12 text-center text-xl border rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400"
            />
          ))}
        </div>

        {message && <p className="text-red-500 text-sm mb-3">{message}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition disabled:opacity-50"
        >
          {loading ? "Verifying..." : "Verify OTP"}
        </button>

        <button
        type="button"
        onClick={() =>
          onBack
            ? onBack()
            : navigate(mode === "signup" ? "/register" : "/forgot-password")
        }
        className="w-full mt-3 text-sm text-indigo-600 hover:underline"
      >
        Back
      </button>
      </form>
      
    </div>
  );
}

export default VerifyOtp;
