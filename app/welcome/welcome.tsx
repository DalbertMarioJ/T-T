import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Mic,
  RotateCcw,
  CheckCircle,
  Sparkles,
  Volume2,
} from "lucide-react";

const styles = {
  screenContainer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "100vh",
    padding: "1rem",
    backgroundImage: "linear-gradient(to bottom right, #eef2ff, #f3e8ff, #fdf2f8)",
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
  },
  card: {
    backgroundColor: "white",
    borderRadius: "1.5rem",
    boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
    padding: "2rem",
    width: "100%",
    maxWidth: "42rem",
    position: "relative",
    overflow: "hidden",
  },
  title: {
    fontSize: "2.25rem",
    fontWeight: "900",
    textAlign: "center",
    backgroundImage: "linear-gradient(to right, #4f46e5, #9333ea, #ec4899)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    marginBottom: "2rem",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
  },
  subtitle: {
    fontSize: "1.5rem",
    fontWeight: "700",
    color: "#4f46e5",
    textAlign: "center",
    minHeight: "4rem",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: "1.5rem",
    gap: "0.5rem",
  },
  baseButton: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.75rem 1.5rem",
    borderRadius: "9999px",
    fontWeight: "600",
    cursor: "pointer",
    transition: "opacity 0.2s",
    border: "none",
  },
};

export default function App() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ height: "", waist: "", shoulder: "" });
  const [recognizedValue, setRecognizedValue] = useState("");
  const [error, setError] = useState(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isClient, setIsClient] = useState(false);

  const recognitionRef = useRef(null);
  const synthRef = useRef(null);
  const processingRef = useRef(false);

  const questions = [
    { key: "height", label: "Say your Height", speech: "Please say your height in centimeters" },
    { key: "waist", label: "Say your Waist Circumference", speech: "Please say your waist circumference in centimeters" },
    { key: "shoulder", label: "Say your Shoulder Width", speech: "Please say your shoulder width in centimeters" },
  ];

  const totalSteps = questions.length;
  const CONFIRM_KEYWORDS = [
    "yes", "yeah", "correct", "confirm"
  ];
  const REJECT_KEYWORDS = ["no", "nope", "wrong", "re-do"];

  // Initialize client and speech synthesis
  useEffect(() => {
    setIsClient(true);
    if (typeof window !== "undefined") {
      synthRef.current = window.speechSynthesis;
      
      // Force load voices
      if (synthRef.current) {
        const loadVoices = () => {
          synthRef.current.getVoices();
        };
        
        if (synthRef.current.getVoices().length > 0) {
          loadVoices();
        } else {
          synthRef.current.addEventListener('voiceschanged', loadVoices);
        }
      }
    }
  }, []);

  // Initialize speech recognition
  useEffect(() => {
    if (!isClient) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.continuous = false;
    recognitionRef.current.interimResults = false;
    recognitionRef.current.lang = "en-US";

    recognitionRef.current.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      const cleanTranscript = transcript.toLowerCase().trim();
      console.log("🎤 Recognized:", cleanTranscript);
      
      // Stop recognition immediately after getting the result
      stopListening(false);

      // Process immediately when we get the result
      if (!processingRef.current) {
        processingRef.current = true;
        processTranscript(cleanTranscript);
      }
    };

    recognitionRef.current.onend = () => {
      console.log("🛑 Recognition ended");
      // Only set listening to false if we didn't stop it manually in onresult
      setListening(false); 
      processingRef.current = false;
    };

    recognitionRef.current.onerror = (event) => {
      console.error("❌ Speech error:", event.error);
      setListening(false);
      processingRef.current = false;

      if (event.error === "no-speech") {
        if (isConfirming) {
          setError("I didn't hear you. Please say YES or NO clearly.");
          setTimeout(() => {
            speakText(`I didn't hear you. Please say yes to confirm, or no to try again.`, () => {
              // Ensure listening starts after error speech
              setTimeout(() => startListening(), 500); 
            });
          }, 1000);
        } else {
          setError("No speech detected. Click the microphone to try again.");
        }
      } else if (event.error === "not-allowed") {
        setError("Microphone access denied. Please allow microphone access.");
      } else if (event.error !== "aborted") {
        setError("Error occurred. Please try again.");
      }
    };

    return () => {
      if (recognitionRef.current) {
        try {
          // Manually stop recognition on unmount to prevent errors
          recognitionRef.current.stop();
        } catch (e) { }
      }
      if (synthRef.current) {
        // Cancel speech on unmount
        synthRef.current.cancel();
      }
    };
  }, [isClient, isConfirming]);


  // CRITICAL FIX: This effect now *only* calls askCurrentQuestion() 
  // when the step changes, relying on the 'transitionToNextStep' 
  // function to handle state cleanup.
  useEffect(() => {
    if (isClient && step >= 1 && step <= totalSteps) {
      askCurrentQuestion();
    }
    // Clean up all state when we transition to the final screen
    if (step > totalSteps) {
        setRecognizedValue('');
        setError(null);
        setIsConfirming(false);
        processingRef.current = false;
    }
  }, [isClient, step]);

  const processTranscript = (transcript) => {
    console.log("⚙️ Processing:", transcript, "| Confirming:", isConfirming);
    
    if (!transcript) {
      processingRef.current = false;
      // Restart listening if we stopped but got no speech, only during confirmation
      if (isConfirming) {
          speakText(`I didn't hear a clear response. Please say yes or no.`, () => {
              setTimeout(() => startListening(), 500);
          });
      }
      return;
    }

    if (isConfirming) {
      handleConfirmationResponse(transcript);
    } else {
      handleValueRecognition(transcript);
    }
  };

  const transitionToConfirmation = (numericValue) => {
    console.log("🔔 Asking confirmation for:", numericValue);
    setRecognizedValue(numericValue);
    setError(null);
    
    // 1. Transition to confirmation mode
    setIsConfirming(true);
    processingRef.current = false; // Reset for the next recognition
    
    // 2. Speak the confirmation question
    speakText(
      `You said ${numericValue} centimeters. Is this correct? Please say yes or no.`,
      () => {
        // 3. Start listening immediately after speaking
        setTimeout(() => startListening(), 500);
      },
      0.85
    );
  };

  const handleValueRecognition = (transcript) => {
    const match = transcript.match(/(\d+)/);

    if (match && match[1]) {
      const numericValue = match[1];
      console.log("✅ Number recognized:", numericValue);
      transitionToConfirmation(numericValue);
    } else {
      console.log("❌ No number found in:", transcript);
      setError("Could not recognize a number. Please try again.");
      setRecognizedValue("");
      setTimeout(() => {
        speakText("I couldn't recognize a number. Please try again.", () => {
          setTimeout(() => startListening(), 500);
        });
      }, 500);
    }
  };

  const handleConfirmationResponse = (transcript) => {
    console.log("🔍 Checking confirmation for:", transcript);

    const isConfirmed = CONFIRM_KEYWORDS.some((keyword) => transcript.includes(keyword));
    const isRejected = REJECT_KEYWORDS.some((keyword) => transcript.includes(keyword));
    
    // Explicitly stop listening before processing the response (already done in onresult but good safeguard)
    stopListening(false);

    if (isConfirmed) {
      console.log("✅ CONFIRMED!");
      setError(null);
      confirmValue();
    } else if (isRejected) {
      console.log("❌ REJECTED!");
      setError(null);
      retryQuestion();
    } else {
      console.log("❓ Unclear response");
      setError(`I heard "${transcript}" but couldn't understand. Please say YES or NO.`);
      // Re-enable listening after the assistant speaks the clarification
      setTimeout(() => {
        speakText(
          `I didn't understand. Please say yes to confirm ${recognizedValue} centimeters, or say no to try again.`,
          () => {
            setTimeout(() => startListening(), 800);
          }
        );
      }, 1500);
    }
  };

  const speakText = (text, callback = () => { }, rate = 0.9) => {
    if (!synthRef.current) {
      callback();
      return;
    }

    // Cancel any ongoing speech
    synthRef.current.cancel();
    
    // Small delay to ensure cancel completes
    setTimeout(() => {
      setSpeaking(true);

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      utterance.pitch = 1;
      utterance.volume = 1;

      utterance.onend = () => {
        console.log("🔊 Speech ended");
        setSpeaking(false);
        // Guarantee the callback (which starts listening) is called here
        callback(); 
      };

      utterance.onerror = (e) => {
        console.error("🔊 Speech error:", e);
        setSpeaking(false);
        callback();
      };

      synthRef.current.speak(utterance);
      console.log("🔊 Speaking:", text.substring(0, 50) + "...");
    }, 100);
  };

  const askCurrentQuestion = () => {
    if (step > totalSteps) return;

    const question = questions[step - 1];
    console.log("❓ Asking question for step", step);
    
    // Ensure the mic is off and confirmation mode is reset before asking
    stopListening(true);
    setIsConfirming(false); 

    // Added a slight delay here to let the state settle before asking/speaking
    setTimeout(() => {
        speakText(question.speech, () => {
            // This callback fires ONLY when the speech is finished, reliably starting the mic
            setTimeout(() => startListening(), 500);
        });
    }, 200);
  };

  const startListening = () => {
    // Wait for speech to finish before starting listening
    if (!recognitionRef.current || speaking) {
      console.log("⏭️ Skipping startListening - busy or not ready");
      return;
    }

    // Prevent starting if already active (more robust check)
    if (listening) {
        return;
    }

    // Final check to make sure no speech is ongoing
    if (synthRef.current && synthRef.current.speaking) {
      console.log("⏭️ Waiting for speech to finish before starting mic...");
      // Self-correcting retry
      setTimeout(() => startListening(), 500); 
      return;
    }

    setError(null);
    processingRef.current = false;

    try {
      console.log("🎤 Starting to listen...");
      setListening(true);
      recognitionRef.current.start();
    } catch (error) {
      console.error("Failed to start listening:", error);
      setListening(false);
      setError("Could not start listening. Please try again.");
    }
  };

  const stopListening = (shouldSetState = true) => {
    if (recognitionRef.current) {
      try {
        // Prevent recursive errors if it's already stopped
        if (listening) {
            recognitionRef.current.stop();
        }
      } catch (error) {
        console.error("Error stopping recognition:", error);
      }
    }
    if (shouldSetState) {
        setListening(false);
    }
  };

  // CRITICAL FIX: New function to manage clean state transition for the next step
  const transitionToNextStep = () => {
    // 1. Reset step-specific state
    setRecognizedValue("");
    setError(null);
    setIsConfirming(false);
    processingRef.current = false;

    // 2. Move to the next step (which will trigger the useEffect to ask the question)
    setStep(step + 1);
  };

  const confirmValue = () => {
    if (!recognizedValue) return;

    console.log("✅ Confirming value:", recognizedValue);
    
    // 1. Update form state
    const currentKey = questions[step - 1].key;
    setForm((prev) => ({ ...prev, [currentKey]: recognizedValue }));

    // 2. Transition to the next step or completion screen
    if (step < totalSteps) {
      // Use the new function for a clean state transition
      setTimeout(() => transitionToNextStep(), 500); 
    } else {
      // Final step: manually set completion state and speak
      setStep(totalSteps + 1);
      speakText("All measurements complete! Your body measurement profile is ready.");
    }
  };

  const retryQuestion = () => {
    console.log("🔄 Retrying question");
    // Ensure all state is reset to the initial step-start condition
    setRecognizedValue("");
    setError(null);
    setIsConfirming(false);
    processingRef.current = false;
    
    speakText("No problem, let's try that again.", () => {
      // Ask the same question again after the assistant speaks
      setTimeout(() => askCurrentQuestion(), 500);
    }, 1.0);
  };

  const resetForm = () => {
    console.log("🔄 Resetting form");
    setForm({ height: "", waist: "", shoulder: "" });
    
    // Clean up all transient state
    setRecognizedValue("");
    setError(null);
    setIsConfirming(false);
    processingRef.current = false;
    
    synthRef.current?.cancel();
    setStep(1); 
  };

  const browserSupported =
    isClient &&
    typeof window !== "undefined" &&
    ("webkitSpeechRecognition" in window || "SpeechRecognition" in window);

  if (!isClient) {
    return (
      <div style={styles.screenContainer}>
        <div style={{ ...styles.card, maxWidth: "28rem", textAlign: "center" }}>
          <h1 style={{ color: "#9ca3af" }}>Loading...</h1>
        </div>
      </div>
    );
  }

  if (!browserSupported) {
    return (
      <div style={styles.screenContainer}>
        <div style={{ ...styles.card, maxWidth: "28rem", textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>⚠️</div>
          <p style={{ color: "#ef4444", fontWeight: "bold", fontSize: "1.25rem", marginBottom: "0.5rem" }}>
            Browser Not Supported
          </p>
          <p style={{ color: "#4b5563" }}>Your browser does not support the Web Speech API. Please use Chrome or Edge.</p>
        </div>
      </div>
    );
  }

  const currentQuestion = step <= totalSteps ? questions[step - 1] : null;

  const Mannequin = () => {
    const heightCm = parseInt(form.height) || 170;
    const waistCm = parseInt(form.waist) || 80;
    const shoulderCm = parseInt(form.shoulder) || 45;

    // Scaling factors for visualization
    const normalizedHeight = Math.max(1.0, Math.min(2.0, (heightCm - 150) / 70 + 1));
    const torsoHeight = 150 * normalizedHeight;

    const waistWidth = Math.min(Math.max(40, waistCm / 1.5), 90);
    const shoulderWidth = Math.min(Math.max(60, shoulderCm * 2), 160);

    const torsoTop = 75;
    const legsStart = torsoTop + torsoHeight;

    return (
      <div style={{ position: "relative", width: "100%", height: "24rem", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg viewBox="0 0 200 420" style={{ width: "100%", height: "100%", maxWidth: "20rem" }}>
          <motion.circle cx="100" cy="40" r="20" fill="#8b5cf6" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: "spring" }} />
          <motion.line x1={100 - shoulderWidth / 2} y1="70" x2={100 + shoulderWidth / 2} y2="70" stroke="#6366f1" strokeWidth="8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.4, duration: 0.8 }} />
          <motion.text x="100" y="65" textAnchor="middle" fill="#4338ca" fontSize="12" fontWeight="bold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
            {form.shoulder} cm
          </motion.text>
          <motion.rect x={100 - waistWidth / 2} y={torsoTop} width={waistWidth} height={torsoHeight} rx="10" fill="#a78bfa" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.5, type: "spring" }} style={{ transformOrigin: "center top" }} />
          <motion.line x1={100 - waistWidth / 2 - 15} y1={torsoTop + torsoHeight / 2} x2={100 + waistWidth / 2 + 15} y2={torsoTop + torsoHeight / 2} stroke="#ec4899" strokeWidth="2" strokeDasharray="5,5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.7, duration: 0.8 }} />
          <motion.text x="100" y={torsoTop + torsoHeight / 2 - 5} textAnchor="middle" fill="#be185d" fontSize="12" fontWeight="bold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
            ⟷ {form.waist} cm
          </motion.text>
          <motion.line x1={100 - shoulderWidth / 2} y1="80" x2={100 - shoulderWidth / 2 - 15} y2={torsoTop + torsoHeight / 2} stroke="#8b5cf6" strokeWidth="6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.6, duration: 0.6 }} />
          <motion.line x1={100 + shoulderWidth / 2} y1="80" x2={100 + shoulderWidth / 2 + 15} y2={torsoTop + torsoHeight / 2} stroke="#8b5cf6" strokeWidth="6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.6, duration: 0.6 }} />
          <motion.line x1="85" y1={legsStart} x2="80" y2="410" stroke="#a78bfa" strokeWidth="8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.7, duration: 0.6 }} />
          <motion.line x1="115" y1={legsStart} x2="120" y2="410" stroke="#a78bfa" strokeWidth="8" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.7, duration: 0.6 }} />
          <motion.line x1="30" y1="20" x2="30" y2="410" stroke="#10b981" strokeWidth="2" strokeDasharray="5,5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.9, duration: 1 }} />
          <motion.polygon points="30,20 27,28 33,28" fill="#10b981" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} />
          <motion.polygon points="30,410 27,402 33,402" fill="#10b981" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }} />
          <motion.text x="15" y="200" textAnchor="middle" fill="#059669" fontSize="14" fontWeight="bold" transform="rotate(-90 15 200)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>
            {form.height} cm
          </motion.text>
        </svg>
      </div>
    );
  };

  return (
    <div style={styles.screenContainer}>
      <div style={styles.card}>
        <div style={{ position: "absolute", top: 0, right: 0, width: "16rem", height: "16rem", backgroundColor: "#e9d5ff", borderRadius: "9999px", filter: "blur(3rem)", opacity: 0.3 }}></div>
        <div style={{ position: "absolute", bottom: 0, left: 0, width: "16rem", height: "16rem", backgroundColor: "#c7d2fe", borderRadius: "9999px", filter: "blur(3rem)", opacity: 0.3 }}></div>

        <div style={{ position: "relative", zIndex: 10 }}>
          <motion.h1 style={styles.title} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
            <Sparkles size={32} style={{ color: "#9333ea" }} />
            Voice Measure Assistant
          </motion.h1>

          <AnimatePresence mode="wait">
            {step <= totalSteps ? (
              <motion.div key={step} initial={{ opacity: 0, x: 100 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -100 }} transition={{ type: "spring", stiffness: 100, damping: 20 }}>
                <div style={{ width: "100%", height: "0.75rem", backgroundColor: "#e5e7eb", borderRadius: "9999px", overflow: "hidden", marginBottom: "1.5rem" }}>
                  <motion.div style={{ height: "100%", backgroundImage: "linear-gradient(to right, #6366f1, #9333ea)", borderRadius: "9999px" }} initial={{ width: 0 }} animate={{ width: `${(step / totalSteps) * 100}%` }} transition={{ duration: 0.5 }} />
                </div>

                <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
                  <span style={{ display: "inline-block", padding: "0.25rem 1rem", backgroundColor: "#e0e7ff", color: "#3730a3", borderRadius: "9999px", fontSize: "0.875rem", fontWeight: "600" }}>
                    Step {step} of {totalSteps}
                  </span>
                </div>

                <h2 style={styles.subtitle}>
                  {speaking && (
                    <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}>
                      <Volume2 size={24} style={{ color: "#f59e0b" }} />
                    </motion.div>
                  )}
                  {isConfirming ? `Confirm: ${recognizedValue} cm?` : currentQuestion.label}
                </h2>

                {(speaking || listening) && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", justifyContent: "center", marginBottom: "1rem" }}>
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        padding: "0.5rem 1rem",
                        borderRadius: "9999px",
                        fontSize: "0.875rem",
                        fontWeight: "600",
                        backgroundColor: speaking ? "#fff7ed" : "#eff6ff",
                        color: speaking ? "#9a3412" : "#1e3a8a",
                      }}
                    >
                      {speaking ? "Assistant Speaking..." : isConfirming ? "Listening for YES or NO" : "Listening for a number..."}
                    </div>
                  </motion.div>
                )}

                <div style={{ position: "relative", marginBottom: "1.5rem" }}>
                  <input
                    type="text"
                    style={{
                      width: "100%",
                      padding: "1rem",
                      textAlign: "center",
                      fontSize: "1.5rem",
                      fontWeight: "bold",
                      borderRadius: "1rem",
                      border: "2px solid",
                      transition: "all 0.3s",
                      outline: "none",
                      borderColor: recognizedValue && !isConfirming ? "#4ade80" : listening ? "#6366f1" : "#d1d5db",
                      backgroundColor: recognizedValue && !isConfirming ? "#f0fdf4" : listening ? "#eef2ff" : "#f9fafb",
                      color: recognizedValue && !isConfirming ? "#16a34a" : listening ? "#4f46e5" : "#9ca3af",
                      boxShadow: recognizedValue && !isConfirming ? "0 10px 15px -3px rgba(74, 222, 128, 0.3)" : listening ? "0 10px 15px -3px rgba(99, 102, 241, 0.3)" : "none",
                    }}
                    placeholder={speaking ? "🔊 Listen..." : listening ? (isConfirming ? "🎤 Say YES or NO" : "🎤 Listening...") : "Ready to listen"}
                    value={recognizedValue || (currentQuestion ? form[currentQuestion.key] : "")}
                    readOnly
                  />
                  <span
                    style={{ position: "absolute", right: "1rem", top: "50%", transform: "translateY(-50%)", color: "#9ca3af", fontWeight: "600" }}
                  >
                    {isConfirming ? "" : "cm"}
                  </span>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{
                      backgroundColor: "#fef2f2",
                      border: "2px solid #fecaca",
                      borderRadius: "0.75rem",
                      padding: "1rem",
                      color: "#ef4444",
                      textAlign: "center",
                      marginBottom: "1rem",
                      fontSize: "0.875rem",
                    }}
                  >
                    {error}
                  </motion.div>
                )}

                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0.75rem", paddingTop: "1rem" }}>
                  {recognizedValue && isConfirming ? (
                    <>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={confirmValue}
                        disabled={speaking || listening}
                        style={{
                          ...styles.baseButton,
                          backgroundImage: "linear-gradient(to right, #10b981, #059669)",
                          color: "white",
                          boxShadow: "0 4px 6px -1px rgba(16, 185, 129, 0.5)",
                          opacity: speaking || listening ? 0.5 : 1,
                        }}
                      >
                        <CheckCircle size={20} />
                        Yes, Confirm
                      </motion.button>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={retryQuestion}
                        disabled={speaking || listening}
                        style={{
                          ...styles.baseButton,
                          backgroundColor: "#e5e7eb",
                          color: "#4b5563",
                          boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                          opacity: speaking || listening ? 0.5 : 1,
                        }}
                      >
                        <RotateCcw size={20} />
                        No, Try Again
                      </motion.button>
                    </>
                  ) : (
                    <>
                      {!speaking && !isConfirming && (
                        <>
                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={listening ? stopListening : startListening}
                            disabled={speaking}
                            style={{
                              ...styles.baseButton,
                              padding: "1rem 2rem",
                              fontWeight: "bold",
                              backgroundImage: listening ? "linear-gradient(to right, #ef4444, #ec4899)" : "linear-gradient(to right, #4f46e5, #9333ea)",
                              color: "white",
                              boxShadow: "0 10px 15px -3px rgba(99, 102, 241, 0.5)",
                              opacity: speaking ? 0.5 : 1,
                            }}
                          >
                            {listening ? (
                              <>
                                <Send size={24} />
                                Stop Listening
                              </>
                            ) : (
                              <>
                                <Mic size={24} />
                                Start Speaking
                              </>
                            )}
                          </motion.button>

                          {!listening && (
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={askCurrentQuestion}
                              disabled={speaking}
                              style={{
                                ...styles.baseButton,
                                backgroundColor: "#fbbf24",
                                color: "#78350f",
                                boxShadow: "0 4px 6px -1px rgba(251, 191, 36, 0.5)",
                                opacity: speaking ? 0.5 : 1,
                              }}
                            >
                              <Volume2 size={20} />
                              Repeat Question
                            </motion.button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="done"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.6, type: "spring" }}
                style={{ textAlign: "center" }}
              >
                <motion.div initial={{ y: -20 }} animate={{ y: 0 }}>
                  <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>✨</div>
                  <h3
                    style={{
                      fontSize: "1.875rem",
                      fontWeight: "bold",
                      backgroundImage: "linear-gradient(to right, #10b981, #059669)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                      marginBottom: "0.5rem",
                    }}
                  >
                    All Measurements Complete!
                  </h3>
                  <p style={{ color: "#4b5563", marginBottom: "1.5rem" }}>Here's your body measurement profile visualized</p>
                </motion.div>

                <div style={{ backgroundImage: "linear-gradient(to bottom right, #eef2ff, #f3e8ff)", borderRadius: "1rem", padding: "1.5rem", border: "2px solid #c7d2fe", marginBottom: "1.5rem" }}>
                  <Mannequin />
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
                  <div style={{ backgroundImage: "linear-gradient(to bottom right, #f0fdf4, #ecfdf5)", borderRadius: "0.75rem", padding: "1rem", textAlign: "center", border: "2px solid #dcfce7" }}>
                    <div style={{ fontSize: "1.875rem", marginBottom: "0.5rem" }}>📏</div>
                    <div style={{ fontSize: "0.75rem", color: "#4b5563", marginBottom: "0.25rem" }}>Height</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#16a34a" }}>{form.height} cm</div>
                  </div>
                  <div style={{ backgroundImage: "linear-gradient(to bottom right, #fff1f2, #fdf2f8)", borderRadius: "0.75rem", padding: "1rem", textAlign: "center", border: "2px solid #fecaca" }}>
                    <div style={{ fontSize: "1.875rem", marginBottom: "0.5rem" }}>⭕</div>
                    <div style={{ fontSize: "0.75rem", color: "#4b5563", marginBottom: "0.25rem" }}>Waist</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#ec4899" }}>{form.waist} cm</div>
                  </div>
                  <div style={{ backgroundImage: "linear-gradient(to bottom right, #eef2ff, #e0e7ff)", borderRadius: "0.75rem", padding: "1rem", textAlign: "center", border: "2px solid #c7d2fe" }}>
                    <div style={{ fontSize: "1.875rem", marginBottom: "0.5rem" }}>↔️</div>
                    <div style={{ fontSize: "0.75rem", color: "#4b5563", marginBottom: "0.25rem" }}>Shoulder</div>
                    <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "#4f46e5" }}>{form.shoulder} cm</div>
                  </div>
                </div>
                
                <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={resetForm}
                    style={{
                        ...styles.baseButton,
                        padding: "1rem 2rem",
                        fontWeight: "bold",
                        backgroundImage: "linear-gradient(to right, #4f46e5, #9333ea)",
                        color: "white",
                        boxShadow: "0 10px 15px -3px rgba(99, 102, 241, 0.5)",
                    }}
                >
                    <RotateCcw size={24} />
                    Start Over
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}