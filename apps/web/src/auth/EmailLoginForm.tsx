import { useState, type FormEvent } from "react";
import {
  emailForgotSchema,
  emailLoginSchema,
  emailRegisterSchema,
  type User,
} from "@island/contracts";
import { LoaderCircle } from "lucide-react";
import { api } from "../api";

type Mode = "login" | "register";
type View = Mode | "forgot" | "sent";
type Schema = { safeParse(input: unknown): { success: true } | { success: false; error: { issues: { message: string }[] } } };

/** The first thing wrong with what was typed, in the shared rules' words. */
function problemWith(schema: Schema, input: unknown) {
  const parsed = schema.safeParse(input);
  return parsed.success ? "" : (parsed.error.issues[0]?.message ?? "请检查填写的内容。");
}

/**
 * Signing in, and signing up, with an email address and a password. It calls
 * the server itself and answers a refusal where it was typed; the session it
 * obtains is handed to `onSignedIn`, which brings the page over to it.
 */
export default function EmailLoginForm({
  reset,
  onSignedIn,
}: {
  /** The server can mail a reset link, so 忘记密码 is offered. */
  reset: boolean;
  onSignedIn: (user: User, registered: boolean) => void | Promise<void>;
}) {
  const [view, setView] = useState<View>("login"),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const registering = view === "register";
  const back = () => {
    setError("");
    setView("login");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    const problem =
      view === "forgot"
        ? problemWith(emailForgotSchema, { email })
        : registering
          ? problemWith(emailRegisterSchema, { email, password, name })
          : problemWith(emailLoginSchema, { email, password });
    if (problem) return setError(problem);
    setBusy(true);
    try {
      if (view === "forgot") {
        const answer = await api<{ message: string }>("/auth/email/forgot", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setNotice(answer.message);
        setView("sent");
      } else {
        const user = await api<User>(`/auth/email/${registering ? "register" : "login"}`, {
          method: "POST",
          body: JSON.stringify(registering ? { email, password, name } : { email, password }),
        });
        await onSignedIn(user, registering);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "没有连上服务器，请稍后再试。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="login-form" onSubmit={(e) => void submit(e)} noValidate>
      {view === "sent" ? (
        <>
          <p className="login-note" role="status">
            {notice}
          </p>
          <button type="button" className="text-button" onClick={back}>
            回到登录
          </button>
        </>
      ) : (
        <>
          {view === "forgot" ? (
            <p className="login-note">填写注册时用的邮箱，我们会发一封重置密码的邮件。</p>
          ) : (
            <div className="login-form-tabs" role="tablist" aria-label="登录或注册">
              <button
                type="button"
                id="login-form-login"
                role="tab"
                aria-selected={!registering}
                aria-controls="login-form-fields"
                onClick={() => { setError(""); setView("login"); }}
              >
                登录
              </button>
              <button
                type="button"
                id="login-form-register"
                role="tab"
                aria-selected={registering}
                aria-controls="login-form-fields"
                onClick={() => { setError(""); setView("register"); }}
              >
                注册
              </button>
            </div>
          )}
          <div
            role="tabpanel"
            id="login-form-fields"
            aria-labelledby={registering ? "login-form-register" : "login-form-login"}
            className="login-form-fields"
          >
            <label>
              邮箱
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            {view !== "forgot" && (
              <label>
                密码
                <input
                  type="password"
                  autoComplete={registering ? "new-password" : "current-password"}
                  placeholder={registering ? "至少 8 位" : ""}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
            )}
            {registering && (
              <label>
                昵称（朋友来访时会看到，可不填）
                <input
                  autoComplete="nickname"
                  maxLength={12}
                  placeholder="岛屿旅人"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {error && (
              <p className="login-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary-button" disabled={busy}>
              {busy && <LoaderCircle size={15} className="spin" />}
              {view === "forgot" ? "发送重置邮件" : registering ? "注册并登录" : "登录"}
            </button>
            {reset && view === "login" && (
              <button type="button" className="text-button login-form-link" onClick={() => { setError(""); setView("forgot"); }}>
                忘记密码？
              </button>
            )}
            {view === "forgot" && (
              <button type="button" className="text-button login-form-link" onClick={back}>
                想起密码了，回到登录
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
