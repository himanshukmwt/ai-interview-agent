import maleAvatar from "../assets/male-ai.png";
import femaleAvatar from "../assets/female-ai.png";
import { motion } from "motion/react";
import Timer from "./Timer";
import {  FaArrowRight, FaMicrophone, FaMicrophoneSlash } from "react-icons/fa";
import { useEffect, useRef, useState } from "react";
import { finishInterview, generateFollowUp, submitAns } from "../services/api";

function Interview({ interviewData, onFinish }) {
  const {interviewId, questions,userName}=interviewData;
  const [isIntroPhase, setIsIntroPhase] = useState(true);

  const [isMicOn, setIsMicOn] = useState(true);
  const recognitionRef = useRef(null);
  const [isAIPlaying, setIsAIPlaying] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState("");
  const [timeLeft, setTimeLeft] = useState(
    questions[0]?.timeLimit || 60
  );

  const [selectedVoice, setSelectedVoice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voiceGender, setVoiceGender] = useState("female");
  const [subtitle, setSubtitle] = useState("");

  const [isFollowUp, setIsFollowUp] = useState(false);
  const [followUpQuestion, setFollowUpQuestion] = useState(null);
  const [followUpTimeLimit, setFollowUpTimeLimit] = useState(60);
  const [isSpeakingSequence, setIsSpeakingSequence] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [voicesReady, setVoicesReady] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState("");

  const isMicOnRef = useRef(isMicOn);
  const isAIPlayingRef = useRef(false);
  const isRecognitionActiveRef = useRef(false);
  const shouldListenRef = useRef(false);
  const restartTimeoutRef = useRef(null);
  const selectedVoiceRef = useRef(selectedVoice);
  const hasSpokenIntroRef = useRef(false);

  useEffect(() => {
    isMicOnRef.current = isMicOn;
  }, [isMicOn]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  const currentQuestion = questions[currentIndex];
  const activeTimeLimit = isFollowUp
    ? followUpTimeLimit
    : currentQuestion?.timeLimit || 60;

  useEffect(() => {
    shouldListenRef.current =
      !isIntroPhase && !isSpeakingSequence && !isSubmitting && !feedback;
  }, [isIntroPhase, isSpeakingSequence, isSubmitting, feedback]);


  useEffect(()=>{
    const loadVoices=()=>{
      const voices=window.speechSynthesis.getVoices();
      if(!voices.length)return;

      //known female voices
      const femaleVoice =
        voices.find(v =>
          v.name.toLowerCase().includes("zira")||
          v.name.toLowerCase().includes("samantha")||
          v.name.toLowerCase().includes("female")
        );

        if(femaleVoice){
          setSelectedVoice(femaleVoice);
          setVoiceGender("female");
          setVoicesReady(true);
          return;
        }

        //known male voices
        const maleVoice=
          voices.find(v =>
          v.name.toLowerCase().includes("david")||
          v.name.toLowerCase().includes("mark")||
          v.name.toLowerCase().includes("male")
        );

        if(maleVoice){
          setSelectedVoice(maleVoice);
          setVoiceGender("male");
          setVoicesReady(true);
          return;
        }

        setSelectedVoice(voices[0]);
        setVoiceGender("female");
        setVoicesReady(true);
    };

    loadVoices();
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    const voiceFallbackTimer = setTimeout(() => {
      setVoicesReady(true);
    }, 1200);
    return () => {
      clearTimeout(voiceFallbackTimer);
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  },[]);

  const avatarSource=voiceGender==="male"?maleAvatar:femaleAvatar;


  const startMic=()=>{
  if(!recognitionRef.current || isAIPlayingRef.current || isRecognitionActiveRef.current){
    return;
  }
    try {
      setMicError("");
      recognitionRef.current.start();
    } catch (error) {
      if (error?.name !== "InvalidStateError") {
        console.log(error);
      }
    }
}

const stopMic=()=>{
  if (restartTimeoutRef.current) {
    clearTimeout(restartTimeoutRef.current);
    restartTimeoutRef.current = null;
  }
  if(recognitionRef.current && isRecognitionActiveRef.current){
    try {
      recognitionRef.current.stop();
    } catch {
      // ignore if recognition was not active
    }
  }
}
  //speak function
  const speakText=(text, { restartMic = true } = {})=>{
    return new Promise((resolve)=>{
      const voice = selectedVoiceRef.current;
      if(!window.speechSynthesis || !voice){
        if (restartMic && isMicOnRef.current) {
          startMic();
        }
        resolve();
        return;
      }

      window.speechSynthesis.cancel();

      const humanText= text
          .replace(/,/g, ", ...")
          .replace(/\./g, ". ...");

      const utterance =new SpeechSynthesisUtterance(humanText);

      utterance.voice = voice;

      utterance.rate=0.92;
      utterance.pitch=1.05;
      utterance.volume=1;

      utterance.onstart = () => {
        isAIPlayingRef.current = true;
        setIsAIPlaying(true);
        stopMic();
      };

      const finishSpeech = (shouldRestartMic) => {
        isAIPlayingRef.current = false;
        setIsAIPlaying(false);
        if (shouldRestartMic && isMicOnRef.current) {
          setTimeout(() => {
            if (!isAIPlayingRef.current && isMicOnRef.current) {
              startMic();
            }
          }, 200);
        }
        setTimeout(() => {
          setSubtitle("");
          resolve();
        }, 300);
      };

      utterance.onend = () => finishSpeech(restartMic);
      utterance.onerror = () => finishSpeech(false);

    setSubtitle(text);

    window.speechSynthesis.speak(utterance);

    })
  };

  useEffect(()=>{
    if(!voicesReady){
      return;
    }
    const runIntro=async()=>{
      if(isIntroPhase){
        if (hasSpokenIntroRef.current) return;
        hasSpokenIntroRef.current = true;
        await speakText(
          `Hi ${userName}, it's great to meet you today. I'll ask you a few questions, Just answer naturally, and take your time. let's begin`,
          { restartMic: false }
        );
        setIsIntroPhase(false);
      }
      else if(currentQuestion){
        setIsSpeakingSequence(true);
        setTimeLeft(currentQuestion.timeLimit || 60);
        await new Promise(r => setTimeout(r,800));

        if(currentIndex === questions.length -1){
          await speakText("Alright, this one might be a bit more challenging", { restartMic: false });
        }
        await speakText(currentQuestion.question, { restartMic: true });
        setIsSpeakingSequence(false);
      }
    }
    runIntro();
  },[voicesReady , isIntroPhase , currentIndex]);

  useEffect(()=>{
    if (isIntroPhase || isSpeakingSequence || !currentQuestion) {
    return;
  }

    const timer=setInterval(()=>{
      setTimeLeft((prev)=>{
        if(prev<=1){
          clearInterval(timer);
          return 0;
        }
        return prev-1;
      })
    },1000);

    return ()=>clearInterval(timer);
  },[isIntroPhase,isSpeakingSequence, currentIndex,isFollowUp]);


  useEffect(() => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;

  recognition.onstart = () => {
    isRecognitionActiveRef.current = true;
    setMicError("");
  };

  recognition.onresult = (event) => {
    let finalChunk = "";
    let interimChunk = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalChunk += (finalChunk ? " " : "") + transcript.trim();
      } else {
        interimChunk += transcript;
      }
    }

    if (finalChunk) {
      setAnswer((prev) =>
        prev.trim() ? `${prev.trim()} ${finalChunk}` : finalChunk
      );
    }
    setInterimTranscript(interimChunk);
  };

  recognition.onerror = (event) => {
    isRecognitionActiveRef.current = false;
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      setMicError("Microphone permission denied. Please allow mic access or type your answer.");
      isMicOnRef.current = false;
      setIsMicOn(false);
    } else if (event.error === "audio-capture") {
      setMicError("No microphone found. Please check your device or type your answer.");
      isMicOnRef.current = false;
      setIsMicOn(false);
    } else if (event.error === "network") {
      setMicError("Voice recognition network error. Toggle mic to retry or type your answer.");
      isMicOnRef.current = false;
      setIsMicOn(false);
    }
  };

  recognition.onend = () => {
    isRecognitionActiveRef.current = false;
    setInterimTranscript("");

    if (
      isMicOnRef.current &&
      !isAIPlayingRef.current &&
      shouldListenRef.current
    ) {
      restartTimeoutRef.current = setTimeout(() => {
        startMic();
      }, 200);
    }
  };

  recognitionRef.current = recognition;

  return () => {
    if (restartTimeoutRef.current) {
      clearTimeout(restartTimeoutRef.current);
      restartTimeoutRef.current = null;
    }
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
  };
}, []);




const toggleMic=()=>{
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) {
    setMicError("Voice recognition is not supported in this browser. Please use Chrome/Edge or type your answer.");
    return;
  }
  const nextMicState = !isMicOn;
  isMicOnRef.current = nextMicState;
  setIsMicOn(nextMicState);

  if (nextMicState) {
    startMic();
  } else {
    stopMic();
  }
};

const submitAnswer=async()=>{
  if(isSubmitting)return;
  shouldListenRef.current = false;
  stopMic();
  setIsSubmitting(true);

  const finalAnswer = [answer.trim(), interimTranscript.trim()]
    .filter(Boolean)
    .join(" ");
  if (interimTranscript.trim()) {
    setAnswer(finalAnswer);
    setInterimTranscript("");
  }

  try{
    const result = await submitAns({
      interviewId,
      questionIndex:currentIndex,
      answer: finalAnswer,
      timeTaken: activeTimeLimit - timeLeft,
      isFollowUp

    });
    setFeedback(result.data.feedback);
    setIsSubmitting(false);
    await speakText(result.data.feedback, { restartMic: false });
  }catch(error){
    console.log(error);
    setIsSubmitting(false);
  }
};

useEffect(() => {
  if (!isFollowUp || !followUpQuestion) return;
  (async () => {
    setIsSpeakingSequence(true);
    setTimeLeft(followUpTimeLimit);
    await speakText(followUpQuestion, { restartMic: true });
    setIsSpeakingSequence(false);
  })();
}, [isFollowUp, followUpQuestion]);

const followUp=async(answeredText)=>{
  if (isFollowUp) {
        setIsFollowUp(false);
        setFollowUpQuestion("");
        setFollowUpTimeLimit(60);
        return false;
    }

  if (!answeredText || !answeredText.trim()) {
    return false;
  }

      try {
        const res = await generateFollowUp({
            interviewId,
            question: currentQuestion.question,
            answer:answeredText,
            questionIndex: currentIndex
        });
        if (res.data.followUp) {
            setFollowUpTimeLimit(res.data.timeLimit || 60);
            setIsFollowUp(true);
            setFollowUpQuestion(res.data.question);
            return true;

        }
         return false;

    } catch (err) {

        console.log(err);
        return false;

    }
}
const handleNext=async()=>{
  if (isTransitioning) return;
  setIsTransitioning(true);
  const answeredText = answer;

  try {
    const hasFollowUp = await followUp(answeredText);

    if (hasFollowUp) {
      setAnswer("");
      setFeedback("");
      return;
    }

    if(currentIndex +1 >=questions.length){
      setAnswer("");
      setFeedback("");
      await finishInter();
      return;
    }

    await speakText("Alright,let's move to the next question.", { restartMic: false });
    setAnswer("");
    setFeedback("");
    setTimeLeft(questions[currentIndex + 1]?.timeLimit || 60);
    setCurrentIndex(currentIndex+1);
  } finally {
    setIsTransitioning(false);
  }
};

const finishInter=async()=>{
  stopMic();
  setIsMicOn(false);
  try{
    const result=await finishInterview({
      interviewId
    });

    console.log(result.data);
    onFinish(result.data);
  }catch(error){
    console.log(error);
  }
};

useEffect(()=>{
  if(isIntroPhase)return;
  if(!currentQuestion)return;

  if(timeLeft===0 && !isSubmitting && !feedback){
    const timeoutId = setTimeout(() => {
      submitAnswer();
    }, 0);
    return () => clearTimeout(timeoutId);
  }
},[timeLeft]);

useEffect(()=>{
  return ()=>{
    if(recognitionRef.current){
      try {
        recognitionRef.current.stop();
        recognitionRef.current.abort();
      } catch {
        // ignore cleanup error
      }
    }
    window.speechSynthesis.cancel();
  };
},[]);



  return (
    <div className="min-h-screen bg-[#F7F6FE] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-260 min-h-[80vh] bg-white rounded-3xl shadow-2xl border border-gray-200 flex flex-col lg:flex-row overflow-hidden">
        {/* video section */}
        <div className="w-full lg:w-[35%] bg-white flex flex-col items-center p-6 space-y-6 border-r border-gray-200">
          <div className="w-full max-w-md rounded-2xl overflow-hidden shadow-xl">

            <img
              src={avatarSource}
              key={avatarSource}
              alt="AI Interviewer"
              className={`w-full h-[250px] object-cover transition-transform duration-500 ${
                isAIPlaying ? "scale-105" : "scale-100"
              }`}
            />
          </div>

          {/* subtitle */}
          {subtitle && (
            <div className="w-full max-w-md bg-gray-50 border border-gray-200 rounded-xl p-4 shadow-sm">
              <p className="text-gray-700 text-sm sm:text-base font-medium text-center leading-relaxed">
                {subtitle}
              </p>

            </div>
          )}


          {/* timer */}
          {!isIntroPhase && !isSpeakingSequence && (
          <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl shadow-md p-6 space-y-5">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">Interview Status</span>
              {isAIPlaying && (
                <span className="text-sm font-semibold text-indigo-400">
                {isAIPlaying ? "AI Speaking": ""}
              </span>)}
            </div>
            <div className="h-px bg-gray-200"></div>

            <div className="flex justify-center">
              <Timer timeLeft={timeLeft} totalTime={activeTimeLimit} />
            </div>

            <div className="h-px bg-gray-200"></div>

            <div className="grid grid-cols-2 gap-6 text-center">
              <div>
                <span className="text-2xl font-bold text-blue-600">{currentIndex+1}</span>
                <span className="text-xs text-gray-400">
                  Current Question{isFollowUp ? " (Follow-up)" : ""}
                </span>
                
              </div>
              <div>
                <span className="text-2xl font-bold text-blue-600">{questions.length}</span>
                <span className="text-xs text-gray-400">Total Questions</span>
              </div>
            </div>
          </div>
          )}
        </div>
        

        {/* Text-section */}
        <div className="flex-1 flex flex-col p-4 sm:p-6 md:p-8 relative">
          <h2 className="text-xl sm:text-2xl font-bold text-indigo-600 mb-4">
            AI Interview Assistant
          </h2>

          {!isIntroPhase && (<div className="relative mb-4 bg-gray-50 p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-sm">
            <p className="text-xs sm:text-sm text-gray-400 mb-2">
              {/* Question {currentIndex+1} of {questions.length} */}
              {isFollowUp
    ? `Follow-up to Question ${currentIndex + 1}`
    : `Question ${currentIndex + 1} of ${questions.length}`}
            </p>
            <div className="text-base sm:text-lg font-semibold text-gray-800  leading-relaxed">
              {isFollowUp ? followUpQuestion: currentQuestion?.question}
            </div>
          </div>)}

          <textarea
            placeholder="Type your answer here..."
            onChange={(e)=>setAnswer(e.target.value)}
            value={answer}
            disabled={isIntroPhase || isSubmitting || Boolean(feedback)}
            className="flex-1 bg-gray-100 p-4 sm:p-6 rounded-2xl resize-none outline-none border border-gray-200 focus:ring-2 focus:ring-indigo-500 transition text-gray-800 disabled:opacity-75"
          />

          {interimTranscript && !feedback && (
            <p className="mt-2 text-xs sm:text-sm text-indigo-600 italic px-1">
              Listening: {interimTranscript}
            </p>
          )}

          {micError && (
            <p className="mt-2 text-xs sm:text-sm text-red-600 px-1">
              {micError}
            </p>
          )}

          {!feedback ? (<div className="flex items-center gap-4 mt-6">
            <motion.button
            onClick={toggleMic}
              whileTap={{ scale: 0.98 }}
              className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded-full bg-black text-white shadow-lg"
            >
             {isMicOn? <FaMicrophone size={20}/>:<FaMicrophoneSlash size={20}/>} 
            </motion.button>
            <motion.button 
            onClick={submitAnswer}
            disabled={isSubmitting || isIntroPhase}
            whileTap={{ scale: 0.95 }}
            className="flex-1 bg-indigo-400 text-white py-3 sm:py-4 rounded-2xl shadow-lg hover:opacity-90 transition font-semibold cursor-pointer disabled:bg-gray-500">
              {isSubmitting?"Submitting...":"Submit Answer"}
            </motion.button>

          </div>):(
            <motion.div
            initial={{opacity:0}}
            animate={{opacity:1}}
            className="mt-6 bg-gray-100 border border-indigo-400 p-5 rounded-2xl shadow-sm">
                <p className="text-gray-700 font-medium mb-4">{feedback}</p>
                <button 
                onClick={handleNext}
                disabled={isTransitioning}
                className="w-full bg-indigo-400 text-white py-3 rounded-xl flex items-center justify-center gap-1 shadow-md hover:opacity-90 transition cursor-pointer disabled:opacity-50">
                  {isTransitioning ? "Loading..." : "Next Question"} <FaArrowRight size={18}/>
                </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Interview;

