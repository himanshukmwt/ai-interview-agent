import Interview from "../models/interviewModel.js";

export const analytics = async (req, res) => {
  try {
    const interviews = await Interview.find({
      userId: req.user._id,
      status: "Completed",
    })
      .sort({ createdAt: 1 })
      .select(
        "role mode finalScore createdAt questions.confidence questions.communication questions.correctness"
      );

    const totalInterviews = interviews.length;

    const highestScore =
      totalInterviews === 0
        ? 0
        : Number(Math.max(...interviews.map((i) => i.finalScore || 0)).toFixed(1));

    const avgScore =
      totalInterviews === 0
        ? 0
        : Number(
            (
              interviews.reduce((sum, i) => sum + (i.finalScore || 0), 0) /
              totalInterviews
            ).toFixed(1)
          );

    let confidence = 0;
    let communication = 0;
    let correctness = 0;
    let totalQuestions = 0;

    interviews.forEach((interview) => {
      interview.questions.forEach((q) => {
        confidence += q.confidence || 0;
        communication += q.communication || 0;
        correctness += q.correctness || 0;

        totalQuestions++;
      });
    });
    confidence =
      totalQuestions === 0 ? 0 : Number((confidence / totalQuestions).toFixed(1));

    communication =
      totalQuestions === 0
        ? 0
        : Number((communication / totalQuestions).toFixed(1));

    correctness =
      totalQuestions === 0 ? 0 : Number((correctness / totalQuestions).toFixed(1));

    const recentInterviews = [...interviews]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 5);

    const performanceGraph = interviews.map((interview, index) => ({
      interview: index + 1,
      score: Number((interview.finalScore || 0).toFixed(1)),
    }));

    return res.status(200).json({
      totalInterviews,
      highestScore,
      avgScore,
      confidence,
      communication,
      correctness,
      performanceGraph,
      recentInterviews,
    });
  } catch (error) {
    console.error("Dashboard analytics error:", error);
    return res.status(500).json({ message: "Failed to load analytics" });
  }
};

