import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import Register from "./pages/Register";
import Login from "./pages/Login";
import Home from "./pages/Home";
import { refreshToken } from "./services/api";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { clearAuth, setAuthLoading, setCredentials } from "./redux/userSlice";
import InterviewPage from "./pages/InterviewPage"
import InterviewHistory from "./pages/InterviewHistory";
import InterviewReport from "./pages/InterviewReport";
import ForgotPassword from "./pages/ForgotPassword";
import VerifyOtp from "./pages/VerifyOTP";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";

function ProtectedRoute({ children }) {
  const { userData, accessToken, authLoading } = useSelector((state) => state.user);
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F6FE]">
        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!userData || !accessToken) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}

function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    localStorage.removeItem("token");

    const initAuth = async () => {
      dispatch(setAuthLoading(true));
      try {
        const result = await refreshToken();
        dispatch(
          setCredentials({
            userData: result.data.user,
            accessToken: result.data.accessToken || result.data.token,
          })
        );
      } catch {
        dispatch(clearAuth());
      }
    };

    initAuth();
  }, [dispatch]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home/>}/>
        <Route path="/register" element={<Register/>}/>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword/>}/>
        <Route path="/verify-otp" element={<VerifyOtp/>}/>
        <Route path="/reset-Password" element={<ResetPassword/>}/>
        <Route
          path="/interview"
          element={
            <ProtectedRoute>
              <InterviewPage/>
            </ProtectedRoute>
          }
        />
        <Route
          path="/history"
          element={
            <ProtectedRoute>
              <InterviewHistory/>
            </ProtectedRoute>
          }
        />
        <Route
          path="/report/:id"
          element={
            <ProtectedRoute>
              <InterviewReport/>
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard/>
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

export default App