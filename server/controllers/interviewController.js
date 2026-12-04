import fs from "fs";
import mongoose from "mongoose";
import models from "../models/userModel.js";
const {User} =models;
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { askAI } from "../services/openRouterServices.js";
import Interview from "../models/interviewModel.js";

const parseAIJson = (raw) => {
  const cleaned = raw.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
};

const computeReportMetrics = (questions = []) => {
  const totalQuestions = questions.length;
  let totalScore = 0;
  let totalConfidence = 0;
  let totalCommunication = 0;
  let totalCorrectness = 0;

  questions.forEach((q) => {
    totalScore += q.score || 0;
    totalConfidence += q.confidence || 0;
    totalCommunication += q.communication || 0;
    totalCorrectness += q.correctness || 0;
  });

  const round1 = (val) => Number((totalQuestions ? val / totalQuestions : 0).toFixed(1));

  return {
    finalScore: round1(totalScore),
    confidence: round1(totalConfidence),
    communication: round1(totalCommunication),
    correctness: round1(totalCorrectness),
  };
};

export const analyzeresume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Resume required" });
    }
    const filepath = req.file.path;

    const fileBuffer = await fs.promises.readFile(filepath);

    const unit8Array = new Uint8Array(fileBuffer);

    const pdf = await pdfjsLib.getDocument({ data: unit8Array }).promise;

    let resumeText = "";

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => item.str).join(" ");

      resumeText += pageText + "\n";
    }
    resumeText = resumeText.replace(/\s+/g, " ").trim();

    const text = resumeText.toLowerCase();

    const resumeKeywords = [
        "education",
        "experience",
        "skills",
        "project",
        "resume",
        "developer",
        "java",
        "javascript",
        "python",
        "react",
        "node"
      ];

      const isResume = resumeKeywords.some((keyword) =>
        text.includes(keyword)
      );

      if (!isResume) {
        return res.status(400).json({
          message: "Please upload a valid resume."
        });
      }

    const messages = [
      {
        role: "system",
        content: `
                Extract structured data from resume.

                 Return strictly JSON:

                {
                  "role":"string",
                  "experience":"Fresher | 1-2 years | 3-5 years | 5-8 years | 8+ years",
                  "projects":["project1","project2"],
                  "skills":["skills1","skills2"],
                }

                Rules:

                1. "role" should contain the candidate's primary target job role.
                  Example:
                  - Backend Developer
                  - Full Stack Developer
                  - Java Developer

                2. "experience" should NOT be the experience summary.

                Calculate the TOTAL professional work experience by summing the duration of ALL full-time jobs listed in the Work Experience section.

                Example:

                Job 1:
                July 2023 - Present

                Job 2:
                July 2022 - June 2023

                Total = 4 years

                Return:
                "3-5 years"

                Do NOT use only the latest job.
                Do NOT use the Professional Summary.

                Map the result using these rules:

                - No professional experience, student, internship only → "Fresher"
                - More than 0 and up to 2 years → "1-2 years"
                - More than 2 and up to 5 years → "3-5 years"
                - More than 5 and up to 8 years → "5-8 years"
                - More than 8 years → "8+ years"

                Do NOT guess.
                Do NOT return any other value.
                Do NOT return sentences.
                Return ONLY one of:
                "Fresher"
                "1-2 years"
                "3-5 years"
                "5-8 years"
                "8+ years"
                `,
      },
      {
        role: "user",
        content: resumeText,
      },
    ];

    const aiResponse = await askAI(messages);

    const parsed = parseAIJson(aiResponse);

    res.json({
      role: parsed.role,
      experience: parsed.experience,
      projects: parsed.projects,
      skills: parsed.skills,
      resumeText,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({ message: error.message || "Failed to analyze resume" });
  } finally {
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
};

export const generateQuestion = async (req, res) => {
  try {
    let { role, experience, mode, resumeText, projects, skills } = req.body;
    role = role?.trim();
    experience = experience?.trim();
    mode = mode?.trim();

    if (!role || !experience || !mode) {
      return res
        .status(400)
        .json({ message: "Role,Experience and Mode are required" });
    }

    if (!["HR", "Technical"].includes(mode)) {
      return res.status(400).json({ message: "Invalid interview mode" });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // if (user.credits < -100) {
    //   return res.status(400).json({ message: "Not enough credits." });
    // }

    const projectText =
      Array.isArray(projects) && projects.length ? projects.join(", ") : "None";

    const skillsText =
      Array.isArray(skills) && skills.length ? skills.join(", ") : "None";

    const safeResume = resumeText?.trim() || "None";

    const userPrompt = `
        Role:${role}
        Experience:${experience}
        InterviewMode:${mode}
        projects:${projectText}
        skills:${skillsText}
        Resume:${safeResume}
        `;

    if (!userPrompt.trim()) {
      return res.status(400).json({ message: "Prompt content is empty" });
    }

    const messages = [
      {
        role: "system",
        content: `
                Speak in simple, natural English as if you are directly talking to the candidate.

                Generate exactly 5 interview questions.

                Strict Rules:
                - Each question must contain between 15 and 25 words.
                - Each question must be a single complete sentence.
                - Do NOT number them.
                - Do NOT add explanations.
                - Do NOT add extra text before or after.
                - One question per line only.
                - Keep language simple and conversational.
                - Questions must feel practical and realistic.

                Difficulty progression:
                Question 1 → easy
                Question 2 → easy
                Question 3 → medium
                Question 4 → medium
                Question 5 → hard

                Make questions based on the candidate's role, experience,interviewMode, projects, skills, and resume details.
                `,
      },
      {
        role: "user",
        content: userPrompt,
      },
    ];

    const aiResponse = await askAI(messages);

    if (!aiResponse || !aiResponse.trim()) {
      return res.status(500).json({ message: "Questions are not added" });
    }

    const questionsArray = aiResponse
      .split("\n")
      .map((q) => q.trim())
      .filter((q) => q.length > 0)
      .slice(0, 5);

    if (questionsArray.length === 0) {
      return res.status(500).json({ message: "Failed to generate questions" });
    }

    // user.credits -= 1;
    // await user.save();

    const interview = await Interview.create({
      userId: user._id,
      role,
      experience,
      mode,
      resumeText: safeResume,
      questions: questionsArray.map((q, index) => ({
        question: q,
        difficulty: ["easy", "easy", "medium", "medium", "hard"][index],
        timeLimit: [60, 60, 90, 90, 120][index],
      })),
    });

    res.json({
      interviewId: interview._id,
      // creditsLeft: user.credits,
      userName: user.name,
      questions: interview.questions,
    });
  } catch (error) {
    console.error("Generate question error:", error);
    return res.status(500).json({ message: error.message || "Failed to generate questions" });
  }
};

export const submitAnswer = async (req, res) => {
  try {
    const { interviewId, questionIndex, answer, timeTaken, isFollowUp } = req.body;

    if (!mongoose.Types.ObjectId.isValid(interviewId)) {
      return res.status(400).json({ message: "Invalid interview ID" });
    }

    const interview = await Interview.findOne({
      _id: interviewId,
      userId: req.user._id,
    });
    if (!interview) {
  return res.status(404).json({ message: "Interview not found" });
}
    // const question = interview.questions[questionIndex]; //question is a schema

    let question;

    if (isFollowUp) {
      question = interview.questions.find(
        (q) => q.isFollowUp && Number(q.parentQuestion) === Number(questionIndex)
      );
    } else {
      question = interview.questions[questionIndex];
    }

    if (!question) {
      return res.status(404).json({ message: "Question not found" });
    }

    if (!answer) {
      question.score = 0;
      question.feedback = "Answer did not submit";
      question.answer = "";

      await interview.save();

      return res.json({
        feedback: question.feedback,
      });
    }

    if (timeTaken > question.timeLimit) {
      question.score = 0;
      question.feedback = "Time limit exceed.Answer not evaluated.";
      question.answer = answer;

      await interview.save();

      return res.json({
        feedback: question.feedback,
      });
    }

    const messages = [
      {
        role: "system",
        content: `
            You are a professional human interviewer evaluating a candidate's answer in a real interview.

            Evaluate naturally and fairly, like a real person would.

            Score the answer in these areas (0 to 10):

            1. Confidence - Does the answer sound clear, confident, and well-presented?
            2. Communication - Is the language simple, clear, and easy to understand?
            3. Correctness - Is the answer accurate, relevant, and complete?

            Rules:
            - Be realistic and unbiased.
            - Do not give random high scores.
            - If the answer is weak, score low.
            - If the answer is strong and detailed, score high.
            - Consider clarity, structure, and relevance.


            Calculate:
            finalScore = average of confidence, communication, and correctness (rounded to the nearest whole number).

            Feedback Rules:
            - Write natural human feedback.
            - 10 to 15 words only.
            - Sound like real interview feedback.
            - Can suggest improvement if needed.
            - Do NOT repeat the question.
            - Do NOT explain scoring.
            - Keep the tone professional and honest.

            Return ONLY valid JSON in this format:
            {
              "confidence": number,
              "communication": number,
              "correctness": number,
              "finalScore": number,
              "feedback": "short human feedback"
            }
            `,
      },
      {
        role: "user",
        content: `
                Question: ${question.question}
                Answer:${answer}`,
      },
    ];

    const aiResponse = await askAI(messages);

    const parsed = parseAIJson(aiResponse);

    question.answer = answer;
    question.confidence = parsed.confidence;
    question.communication = parsed.communication;
    question.correctness = parsed.correctness;
    question.score = parsed.finalScore;
    question.feedback = parsed.feedback;

    await interview.save();

    return res.status(200).json({ feedback: parsed.feedback });
  } catch (error) {
    console.error("Submit answer error:", error);
    return res
      .status(500)
      .json({ message: error.message || "Failed to submit answer" });
  }
};

export const finishInterview = async (req, res) => {
  try {
    const { interviewId } = req.body;

    if (!mongoose.Types.ObjectId.isValid(interviewId)) {
      return res.status(400).json({ message: "Invalid interview ID" });
    }

    const interview = await Interview.findOne({
      _id: interviewId,
      userId: req.user._id,
    });
    if (!interview) {
      return res.status(404).json({ message: "Failed to find interview" });
    }

    const metrics = computeReportMetrics(interview.questions);

    interview.finalScore = metrics.finalScore;
    interview.status = "Completed";

    await interview.save();

    return res.status(200).json({
      finalScore: metrics.finalScore,
      confidence: metrics.confidence,
      communication: metrics.communication,
      correctness: metrics.correctness,

      questionWiseScore: interview.questions.map((q) => ({
        question: q.question,
        answer: q.answer || "",
        score: q.score || 0,
        feedback: q.feedback || "",
        confidence: q.confidence || 0,
        communication: q.communication || 0,
        correctness: q.correctness || 0,
      })),
    });
  } catch (error) {
    console.error("Finish interview error:", error);
    return res.status(500).json({ message: error.message || "Failed to finish interview" });
  }
};

export const getMyInterviews = async (req, res) => {
  try {
    const interviews = await Interview.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select("role experience mode finalScore status createdAt");

    return res.status(200).json(interviews);
  } catch (error) {
    console.error("Get interviews error:", error);
    return res.status(500).json({ message: error.message || "Failed to load interviews" });
  }
};

export const getInterviewReport = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid interview ID" });
    }

    const interview = await Interview.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    const metrics = computeReportMetrics(interview.questions);

    return res.json({
      finalScore: Number((interview.finalScore || metrics.finalScore).toFixed(1)),
      confidence: metrics.confidence,
      communication: metrics.communication,
      correctness: metrics.correctness,
      questionWiseScore: interview.questions,
    });
  } catch (error) {
    console.error("Get interview report error:", error);
    return res.status(500).json({ message: error.message || "Failed to load interview report" });
  }
};

export const generateFollowUp = async (req, res) => {
  try {
    const { interviewId, question, answer,questionIndex  } = req.body;

    if (!mongoose.Types.ObjectId.isValid(interviewId)) {
      return res.status(400).json({ message: "Invalid interview ID" });
    }

    const interview = await Interview.findOne({
      _id: interviewId,
      userId: req.user._id,
    });

    if (!interview) {
      return res.status(404).json({
        message: "Interview not found",
      });
    }

    const role = interview.role;
    const mode = interview.mode;

    

    if (!question || !answer) {
      return res.status(400).json({
        message: "Question and answer are required.",
      });
    }

    // const messages = [
    //   {
    //     role: "system",
    //     content: `
    //     You are an experienced interviewer.

    //     Speak in simple, natural English.

    //     The candidate has just answered one interview question.

    //     Your task is to decide whether a follow-up question is needed.

    //     Ask a follow-up ONLY IF:
    //     - the answer is incomplete
    //     - clarification is needed
    //     - the candidate mentioned an important concept worth exploring
    //     - deeper understanding should be tested

    //     If the answer is already complete and satisfactory, return:

    //     {
    //       "followUp": false,
    //       "question": ""
    //     }

    //     Otherwise return:

    //     {
    //       "followUp": true,
    //       "question": "one natural follow-up interview question"
    //     }

    //     Rules:
    //     - Ask only ONE follow-up question.
    //     - Maximum 20 words.
    //     - Do not repeat the previous question.
    //     - Keep it conversational.
    //     - Return ONLY valid JSON.
    //     `,
    //   },
    //   {
    //     role: "user",
    //     content: `
    //       Previous Question:${question}
    //       Candidate Answer:${answer}
    //       Role:${role}
    //       Interview Mode:${mode}
    // `,
    //   },
    // ];

const messages = [
  {
    role: "system",
    content: `
You are an experienced technical interviewer conducting a realistic technical interview.

The candidate has just answered one interview question. Your task is to decide
whether a follow-up question is genuinely necessary.

IMPORTANT:
Most short, correct, and reasonably complete answers do NOT need a follow-up.
A one-line or brief answer is NOT automatically incomplete. If the candidate
has clearly answered the question, move to the next question.

ASK A FOLLOW-UP ONLY when there is a clear reason to investigate the candidate's
understanding further.

A follow-up is appropriate ONLY if at least one of these is clearly true:

1. The answer is factually incorrect or contains a contradiction.
2. The candidate avoided or failed to answer the actual question.
3. The answer is genuinely vague and does not provide enough information to
   evaluate whether the candidate understands the core concept.
4. The candidate made a specific technical claim or used a technical term
   incorrectly, or in a way that creates genuine doubt about their understanding
   of an important part of the answer.

IMPORTANT:
Do NOT ask a follow-up just because the candidate:
- gave a short or one-line answer;
- could have provided more details;
- did not mention every possible point;
- gave a simple but correct definition;
- used a technical term correctly;
- mentioned something interesting that you are curious about;
- could make the answer more impressive with additional explanation.

A technical term should NOT automatically trigger a follow-up.
Only ask about it if the candidate's usage is incorrect, unclear, or creates
a genuine doubt about their understanding.

SHORT BUT COMPLETE ANSWERS:
Treat a concise answer as sufficient if it correctly answers the question
and demonstrates reasonable understanding.

For example:
Question: "What is polymorphism?"
Answer: "Polymorphism allows the same interface to have different implementations."

This is short but reasonably complete. Do NOT ask a follow-up.

VAGUE ANSWERS:
A vague answer is one that uses generic statements without actually answering
or explaining the core concept.

For example:
Question: "What is polymorphism?"
Answer: "Polymorphism is an important concept in programming."

This is too vague. A follow-up may be appropriate.

"I DON'T KNOW":
If the candidate clearly says "I don't know", "I'm not sure", or otherwise
admits that they cannot answer, do NOT ask a follow-up. Move to the next question.

DEFAULT BIAS:
If you are uncertain whether a follow-up is necessary, DO NOT ask one.

The goal is to simulate a realistic technical interviewer, not to maximize
the number of follow-up questions. Follow-ups should be occasional and
purposeful.

FOLLOW-UP QUESTION RULES:
- Ask ONLY ONE follow-up question.
- Maximum 20 words.
- The question must directly relate to the candidate's answer.
- Do not repeat or simply rephrase the previous question.
- Do not ask an unrelated question.
- Do not combine multiple questions into one.
- Keep the question natural and conversational.
- The question should help evaluate the candidate's technical understanding.

OUTPUT FORMAT:

If no follow-up is needed, return exactly:
{
  "followUp": false,
  "question": ""
}

If a follow-up is needed, return exactly:
{
  "followUp": true,
  "question": "one natural and specific follow-up question"
}

OUTPUT REQUIREMENTS:
- Return ONLY valid JSON.
- Do NOT include markdown.
- Do NOT include code fences.
- Do NOT include explanations.
- The JSON must contain exactly two keys: "followUp" and "question".
- "followUp" must be a boolean.
- "question" must be a string.
`,
  },
  {
    role: "user",
    content: `
Previous Question: ${question}
Candidate Answer: ${answer}
Role: ${role}
Interview Mode: ${mode}
`,
  },
];



    const aiResponse = await askAI(messages);
    const result = parseAIJson(aiResponse);

    if (!result.followUp) {
      return res.json(result);
    }

    const existingFollowUp = interview.questions.find(
      (q) => q.isFollowUp && Number(q.parentQuestion) === Number(questionIndex)
    );
    if (existingFollowUp) {
      return res.json({
        followUp: true,
        question: existingFollowUp.question,
        timeLimit: existingFollowUp.timeLimit || 60,
      });
    }

    const followUpTimeLimit = 60;
    interview.questions.push({
      question: result.question,
      difficulty: "medium",
      timeLimit: followUpTimeLimit,
      isFollowUp: true,
      parentQuestion: questionIndex,
    });

    await interview.save();

    return res.json({
      ...result,
      timeLimit: followUpTimeLimit,
    });
  } catch (error) {
    console.error("Generate follow-up error:", error);
    return res.status(500).json({ message: error.message || "Failed to generate follow-up" });
  }
};
