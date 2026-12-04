import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getInterviewReport } from "../services/api";
import Report from "../components/Report";

function InterviewReport() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const fetchReport = async () => {
      try {
        const result = await getInterviewReport(id);
        if (active) {
          setReport(result.data);
          setError("");
        }
      } catch (err) {
        console.log(err);
        if (active) {
          setError(
            err.response?.data?.message || "Failed to load interview report."
          );
        }
      }
    };
    fetchReport();
    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-red-600 text-lg font-medium">{error}</p>
        <button
          onClick={() => navigate("/history")}
          className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition cursor-pointer"
        >
          Back to History
        </button>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500 text-lg">Loading Report...</p>
      </div>
    );
  }

  return <Report report={report} />;
}

export default InterviewReport;