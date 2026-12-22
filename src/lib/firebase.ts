import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyBSQWTHsRALOpnfMsDBuAE2_cNzV9U_lvQ",
  authDomain: "clariod.firebaseapp.com",
  projectId: "clariod",
  storageBucket: "clariod.firebasestorage.app",
  messagingSenderId: "761014108266",
  appId: "1:761014108266:web:17551e732596cfa117ca13",
  measurementId: "G-7DQDE81SNT",
};

// Initialize Firebase app
export const app = initializeApp(firebaseConfig);

// Initialize Analytics only when supported in the current browser context
export let analytics: Analytics | null = null;

if (typeof window !== "undefined") {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics initialization errors in restricted environments
    });
}
