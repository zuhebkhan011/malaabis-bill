import { useState } from "react";
import { loginRequest } from "../services/authService";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const data = await loginRequest(username.trim(), password);
      onLogin(data.user);
    } catch (err) {
      setErrorMessage(err.message || "Invalid username or password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-[#131313] text-[#e2e2e2] min-h-screen flex flex-col items-center justify-center p-6 pt-safe pb-safe md:p-10 font-body antialiased">
      <main className="w-full max-w-md mx-auto flex flex-col items-center gap-8 animate-fade-in-up">
        {/* Brand Identity */}
        <header className="text-center flex flex-col items-center gap-4 w-full">
          <div className="relative group">
            <img
              src="/logo.png"
              alt="Malaabis Studio"
              className="h-36 sm:h-44 w-auto object-contain drop-shadow-[0_0_32px_rgba(212,175,55,0.5)] transition-transform duration-700 group-hover:scale-105"
              onError={(e) => {
                e.target.style.display = "none";
                const fallback = document.getElementById("login-logo-fallback");
                if (fallback) fallback.style.display = "flex";
              }}
            />
            <div
              id="login-logo-fallback"
              className="hidden h-24 w-24 rounded-full bg-surface-container items-center justify-center border border-primary/30 shadow-lg relative overflow-hidden mx-auto"
            >
              <div className="absolute inset-0 bg-gradient-to-tr from-primary/10 to-transparent opacity-60" />
              <span
                className="material-symbols-outlined text-[48px] text-primary"
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                stars
              </span>
            </div>
          </div>

          <div>
            <h1 className="font-headline text-3xl md:text-4xl text-primary tracking-widest mt-2">
              MALAABIS
            </h1>
            <p className="text-[12px] font-semibold tracking-[0.2em] text-outline mt-2 uppercase">
              STUDIO — Premium POS
            </p>
          </div>
        </header>

        {/* Login Card */}
        <section className="w-full bg-[#121212] rounded-2xl border border-outline/20 p-6 md:p-8 shadow-2xl relative overflow-hidden backdrop-blur-sm">
          <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent" />

          <div className="mb-7 text-center">
            <h2 className="font-headline text-2xl text-on-surface mb-2">Staff Login</h2>
            <p className="text-sm text-secondary">
              Sign in to access Malaabis Studio POS &amp; Inventory.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2.5"
            >
              <span className="material-symbols-outlined text-base shrink-0 mt-0.5 text-red-400">
                error
              </span>
              <span>{errorMessage}</span>
            </div>
          )}

          <form className="flex flex-col gap-6 w-full" onSubmit={handleSubmit}>
            {/* Username Input */}
            <div className="relative group">
              <label
                className="absolute -top-2 left-3 bg-[#121212] px-1 text-[10px] font-semibold tracking-wider text-outline group-focus-within:text-primary transition-colors z-10"
                htmlFor="username"
              >
                USERNAME
              </label>
              <input
                className="w-full bg-[#1C1C1C] border border-[#4d4635] rounded-lg px-4 py-4 pr-11 text-on-surface focus:outline-none focus:ring-0 focus:border-primary transition-colors text-sm h-[56px]"
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
                disabled={isSubmitting}
              />
              <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-outline/50 group-focus-within:text-primary transition-colors pointer-events-none">
                person
              </span>
            </div>

            {/* Password Input */}
            <div className="relative group">
              <label
                className="absolute -top-2 left-3 bg-[#121212] px-1 text-[10px] font-semibold tracking-wider text-outline group-focus-within:text-primary transition-colors z-10"
                htmlFor="password"
              >
                PASSWORD
              </label>
              <input
                className="w-full bg-[#1C1C1C] border border-[#4d4635] rounded-lg px-4 py-4 pr-12 text-on-surface focus:outline-none focus:ring-0 focus:border-primary transition-colors text-sm h-[56px]"
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                disabled={isSubmitting}
              />
              <button
                aria-label="Toggle password visibility"
                className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 text-outline/50 hover:text-on-surface transition-colors focus:outline-none cursor-pointer"
                onClick={() => setShowPassword(!showPassword)}
                type="button"
                tabIndex={-1}
              >
                {showPassword ? "visibility" : "visibility_off"}
              </button>
            </div>

            {/* Submit Button */}
            <button
              className="w-full min-h-[52px] bg-primary text-black font-semibold text-xs uppercase tracking-wider rounded-lg mt-1 hover:bg-[#ffe088] active:scale-[0.98] transition-all duration-200 shadow-[0_4px_14px_0_rgba(212,175,55,0.2)] hover:shadow-[0_6px_20px_rgba(212,175,55,0.3)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              type="submit"
              id="login-submit-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Login Securely</span>
              )}
            </button>
          </form>
        </section>

        {/* Footer Info */}
        <footer className="text-center mt-auto pb-4">
          <p className="text-xs text-outline/50 flex items-center justify-center gap-1">
            <span className="material-symbols-outlined text-[16px]">lock</span>
            Protected Access — Malaabis Studio POS
          </p>
        </footer>
      </main>
    </div>
  );
}
