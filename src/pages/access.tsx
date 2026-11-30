import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Briefcase, Check, ListChecks, MailCheck, TrendingUp, Users } from "lucide-react";
import "./onboarding.css";
import {
  cache,
  client,
  demoAccounts,
  signOut,
  edge,
  internalPath,
  isRecoveryLink,
  rpc,
  useRpc,
} from "../api";
import type { Profile } from "../api";
import { useAuth, useBootstrap } from "../auth";
import { useProfileTheme } from "../theme";
import { Captcha, captchaToken, resetCaptcha } from "../captcha";
import { brandAssetUrl } from "../brand";
import { AccessBrand, AccessLayout, InstallationLogo, accessColor } from "../access-layout";
import { readAccessScreen } from "../access-screen";
import { readModules, shelfLabel } from "../modules";
import {
  Action,
  CheckField,
  Field,
  Password,
  Form,
  Heading,
  Loading,
  Notice,
  QueryState,
  RouteFocus,
  value,
} from "../ui";

export type PublicContext = {
  name: string;
  modules?: unknown;
  logo_light?: string | null;
  logo_dark?: string | null;
  logo_light_ratio?: number | null;
  logo_dark_ratio?: number | null;
  brand_color?: string;
  portal_enabled?: boolean;
  /** Só com a Prateleira ligada; antes da 2.18.0, ausente. */
  shelf_name?: string | null;
  access_screen?: unknown;
  registration_enabled: boolean;
  legal_ready: boolean;
  legal_versions: {
    id: string;
    kind: string;
    title?: string;
    body?: string;
    version?: string;
  }[];
  plans: unknown[];
};
/**
 * Com `portal`, a moldura do visitante do portal público: a marca leva ao catálogo, a Prateleira ligada põe Cursos e o nome
 * dela no topo, e o topo traz Entrar e Criar conta, com volta a `returnTo`.
 */
export function PublicFrame({ children, portal }: { children: React.ReactNode; portal?: { returnTo: string } }) {
  const context = useRpc<PublicContext>("app_public_context");
  const name = context.data?.name || "Icarus";
  const back = portal && encodeURIComponent(portal.returnTo);
  return (
    <div className={portal ? "public-layout portal" : "public-layout"}>
      <header className={portal ? "public-top portal-top" : "public-top"}>
        <Link to={portal ? "/" : "/entrar"} aria-label={`${name}, início`}
          className={[portal && "portal-brand", name !== "Icarus" && "public-installation-name"].filter(Boolean).join(" ") || undefined}>
          <InstallationLogo context={context.data} />
        </Link>
        {portal && readModules(context.data?.modules).shelf && (
          <nav className="portal-links" aria-label="Seções do portal">
            <NavLink to="/" end>Cursos</NavLink>
            <NavLink to="/prateleira" end>{shelfLabel(context.data?.shelf_name)}</NavLink>
          </nav>
        )}
        {portal ? (
          <nav className="portal-actions" aria-label="Acesso">
            <Link className="button" to={`/entrar?returnTo=${back}`}>Entrar</Link>
            {context.data?.registration_enabled && <Link className="button primary" to={`/cadastro?returnTo=${back}`}>Criar conta</Link>}
          </nav>
        ) : readModules(context.data?.modules).help && <Link to="/ajuda">Central de ajuda</Link>}
      </header>
      <main id="main" className={portal ? "public-main portal-main" : "public-main"}>
        <RouteFocus name={name} />
        {children}
      </main>
      <footer>
        <Link to="/termos">Termos de uso</Link>
        <Link to="/privacidade">Privacidade</Link>
      </footer>
    </div>
  );
}
/**
 * Moldura das telas de entrar, com a personalização da tela de acesso. Enquanto o contexto carrega, só o carregando,
 * para a tela não trocar de layout; sem ele (falha ou banco sem a 2.18.0), o Clássico, a tela de antes.
 */
export function AccessFrame({ children }: { children: ReactNode }) {
  // A chave de useRpc; o login limpa o cache, e a tela anterior fica até o contexto voltar, sem desmontar o formulário do código.
  const context = useQuery({ queryKey: ["app_public_context", {}], queryFn: () => rpc<PublicContext>("app_public_context"),
    placeholderData: keepPreviousData });
  if (context.isPending) return <main id="main" className="access-loading"><Loading /></main>;
  const data = context.data;
  const screen = readAccessScreen(data?.access_screen), logo = brandAssetUrl(screen.logo_path);
  return (
    <AccessLayout screen={screen} color={accessColor(data)}
      imageUrl={screen.background === "image" ? brandAssetUrl(screen.background_path) : null}
      help={readModules(data?.modules).help}
      logo={<AccessBrand context={data} override={logo ? { src: logo, ratio: screen.logo_ratio ?? undefined } : null} />}>
      {children}
      <RouteFocus name={data?.name || "Icarus"} />
    </AccessLayout>
  );
}
// Os 12 caracteres dos campos, com os tipos que o Auth exige (password_requirements); igual no cadastro, no convite e na nova senha.
const passwordHint = "12 ou mais caracteres, com maiúscula, minúscula, número e símbolo.";
export function PasswordSetup() {
  return (
    <AccessFrame>
      <Heading title="Defina sua primeira senha">
        Conclua o convite para acessar a área de membros.
      </Heading>
      <Form
        draft={false}
        label="Definir senha e continuar"
        onSave={async (data, form) => {
          try {
            const password = value(data, "password");
            if (password !== value(data, "confirm"))
              throw new Error("As senhas precisam ser iguais.");
            await edge("password-setup", { password });
            await cache.invalidateQueries({ queryKey: ["bootstrap"] });
          } finally {
            form.reset();
          }
        }}
      >
        <Password
          label="Nova senha"
          hint={passwordHint}
          name="password"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
        <Password
          label="Confirme sua nova senha"
          name="confirm"
          autoComplete="new-password"
          required
          minLength={12}
        />
      </Form>
      <Action
        run={async () => {
          await signOut();
        }}
      >
        Sair e usar outra conta
      </Action>
    </AccessFrame>
  );
}
function Login({ target }: { target: string }) {
  const { session, loading } = useAuth(), navigate = useNavigate();
  const destination = import.meta.env.MODE === "demo" && target === "/app/cursos" &&
    demoAccounts?.some((account) => account.role === "admin" && account.email === session?.user.email)
      ? "/admin/dashboard" : target;
  const [factors, setFactors] = useState<
    { id: string; friendly_name?: string }[]
  >([]);
  const [checking, setChecking] = useState(false),
    [failure, setFailure] = useState(""),
    [needsConfirmation, setNeedsConfirmation] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null),
    remembering = useRef(false);
  useEffect(() => {
    let active = true;
    setFactors([]);
    setFailure("");
    if (!session) {
      setChecking(false);
      return;
    }
    setChecking(true);
    async function check() {
      try {
        const { data, error } = await client().auth.mfa
          .getAuthenticatorAssuranceLevel();
        if (error) throw error;
        if (!active) return;
        if (
          data.currentLevel === "aal2" ||
          (data.currentLevel === "aal1" && data.nextLevel === "aal1")
        ) {
          // Com a caixa marcada, quem navega é o envio, depois de tentar lembrar, para levar o aviso de falha.
          if (!remembering.current) navigate(destination, { replace: true });
          return;
        }
        const result = await client().auth.mfa.listFactors();
        if (result.error) throw result.error;
        if (!active) return;
        const verified = result.data.totp.filter((factor) =>
          factor.status === "verified"
        );
        if (!verified.length) {
          throw new Error(
            "Não foi possível consultar seu autenticador. Tente novamente.",
          );
        }
        setFactors(verified);
      } catch (error) {
        if (active) {
          setFailure(
            error instanceof Error
              ? error.message
              : "Não foi possível verificar seu acesso.",
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    void check();
    return () => {
      active = false;
    };
  }, [session?.access_token, destination, navigate]);
  useEffect(() => {
    if (factors.length) codeInput.current?.focus();
  }, [factors]);
  return (
    <AccessFrame>
      <Heading title="Entre na sua área de membros" />
      {import.meta.env.MODE === "demo" && demoAccounts && <Notice>
        <p>Demonstração com dados fictícios. Escolha um perfil ou use as credenciais abaixo.</p>
        <div className="actions">
          {demoAccounts.map(({ email, password, label, role }) => <Action key={role} run={async () => {
            const { error } = await client().auth.signInWithPassword({ email, password });
            if (error) throw error;
          }}>Entrar como {label.toLocaleLowerCase("pt-BR")}</Action>)}
        </div>
        <dl>{demoAccounts.map(({ email, password, label }) =>
          <div key={email}><dt>{label}</dt><dd>{email} · <code>{password}</code></dd></div>
        )}</dl>
      </Notice>}
      {failure && <Notice error>{failure}</Notice>}
      <Form
        draft={false}
        label={factors.length ? "Verificar e entrar" : "Entrar"}
        successMessage=""
        disabled={loading || checking || (!!session && !factors.length)}
        onSave={async (data, form) => {
          // Desafio por resolver é recusa local, antes do try: nada chegou ao Auth, então a senha e o desafio ficam.
          // A etapa do código não tem desafio: a senha já passou por ele.
          const token = factors.length ? undefined : captchaToken(data);
          try {
            if (factors.length) {
              const factorId = factors.length === 1
                ? factors[0].id
                : value(data, "factor");
              const remember = data.get("remember") === "on";
              let notRemembered = false;
              remembering.current = remember;
              try {
                const { error } = await client().auth.mfa.challengeAndVerify({
                  factorId,
                  code: value(data, "code"),
                });
                if (error) throw error;
              } catch (error) {
                remembering.current = false;
                throw error;
              }
              // O código já passou: se lembrar falhar, a pessoa entra com a sessão comum e recebe o aviso.
              if (remember) notRemembered = await rpc("app_remember_session").then(() => false, () => true);
              navigate(destination, { replace: true, state: notRemembered ? { notRemembered } : undefined });
            } else {
              setNeedsConfirmation(false);
              const { error } = await client().auth.signInWithPassword({
                email: value(data, "email"),
                password: String(data.get("password") ?? ""),
                options: { captchaToken: token },
              });
              if (error?.code === "email_not_confirmed") {
                setNeedsConfirmation(true);
                throw new Error("Confirme seu email antes de entrar. Você pode solicitar um novo link abaixo.");
              }
              if (error) throw error;
            }
          } finally {
            resetCaptcha();
            form.querySelectorAll<HTMLInputElement>(
              "input[data-sensitive=password], input[name=code]",
            ).forEach((input) => {
              input.value = "";
            });
          }
        }}
      >
        <>
          {checking && <Loading />}
          {factors.length
            ? (
              <>
                <p role="status">
                  Informe o código do seu aplicativo autenticador para
                  concluir o acesso.
                </p>
                {factors.length > 1 && (
                  <Field label="Autenticador">
                    <select name="factor">
                      {factors.map((factor) => (
                        <option key={factor.id} value={factor.id}>
                          {factor.friendly_name || "Aplicativo autenticador"}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <Field label="Código de seis dígitos">
                  <input
                    ref={codeInput}
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    minLength={6}
                    maxLength={6}
                    required
                  />
                </Field>
                <label className="check">
                  <input type="checkbox" name="remember" />
                  Lembrar por 15 dias
                </label>
              </>
            )
            : (
              <>
                <Field label="Email">
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    onChange={() => setNeedsConfirmation(false)}
                  />
                </Field>
                <div className="login-password">
                  <Password
                    label="Senha"
                    name="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                  />
                  {!session && (
                    <div className="login-recovery">
                      <Link className="text-action" to={"/recuperar?returnTo=" + encodeURIComponent(target)}>
                        Esqueci minha senha
                      </Link>
                    </div>
                  )}
                </div>
                <Captcha />
              </>
            )}
        </>
      </Form>
      {session
        ? (
          <Action
            run={async () => {
              await signOut();
            }}
          >
            Voltar para email e senha
          </Action>
        )
        : (
          <>
            {needsConfirmation && (
              <p className="login-confirmation">
                <Link className="text-action" to={"/confirmar-email?returnTo=" + encodeURIComponent(target)}>
                  Reenviar confirmação de email
                </Link>
              </p>
            )}
            <p className="login-signup">
              Ainda não tem conta?{" "}
              <Link className="text-action" to={"/cadastro?returnTo=" + encodeURIComponent(target)}>
                Criar conta
              </Link>
            </p>
          </>
        )}
    </AccessFrame>
  );
}

type EmailAccessMode = "register" | "forgot" | "confirm";

export function Access({
  mode,
}: {
  mode: "login" | "reset" | EmailAccessMode;
}) {
  const [params] = useSearchParams();
  const target = internalPath(params.get("returnTo"));
  if (mode === "login") return <Login target={target} />;
  return <AccessForm key={mode} mode={mode} target={target} />;
}

function AccessForm({ mode, target }: { mode: "reset" | EmailAccessMode; target: string }) {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  // Não é o `location` global: as URLs de retorno do Auth usam location.origin.
  const route = useLocation();
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<{ mode: EmailAccessMode; email: string } | null>(null);
  const context = useRpc<PublicContext>("app_public_context");
  // Cadastro em duas etapas: a 2 é uma entrada do histórico marcada por esta montagem; o voltar leva à 1 e recarregar começa nela.
  const [entry] = useState(Math.random);
  const step = mode === "register" && route.state?.signup === entry ? 2 : 1;
  const [username, setUsername] = useState("");
  const stepOne = useRef<HTMLDivElement>(null), stepTitle = useRef<HTMLHeadingElement>(null), shownStep = useRef(step);
  const backToData = useRef<() => void>(undefined), progress = useId();
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    // O avançar do navegador pode trazer a etapa 2 com a 1 inválida (editada depois de voltar): volta e mostra o erro no campo.
    if (step === 2 && !Array.from(stepOne.current?.querySelectorAll("input") ?? []).every((input) => input.checkValidity())) {
      navigate(-1);
      return;
    }
    // O gerenciador de senhas associa a senha nova a este email, também quando ele foi editado antes do avançar do navegador.
    if (step === 2) setUsername(stepOne.current?.querySelector<HTMLInputElement>("input[name=email]")?.value.trim() ?? "");
    stepTitle.current?.focus();
    backToData.current?.();
    backToData.current = undefined;
  }, [step]);
  const returnTo = encodeURIComponent(target);
  const loginPath = `/entrar?returnTo=${returnTo}`;

  if (sent) {
    const email = <strong style={{ overflowWrap: "anywhere" }}>{sent.email}</strong>;
    return (
      <AccessFrame>
        <MailCheck
          size={28}
          aria-hidden="true"
          style={{ display: "block", marginBlockEnd: "var(--stitch-space-sm)" }}
        />
        <Heading title="Confira seu email">
          {sent.mode === "register" && <>
            Se o endereço puder ser cadastrado, você vai receber um link de confirmação em {email}. Abra a mensagem e clique no link para ativar sua conta.
          </>}
          {sent.mode === "forgot" && <>Se houver uma conta com {email}, você vai receber um link para criar uma nova senha.</>}
          {sent.mode === "confirm" && <>Se houver uma confirmação pendente para {email}, enviamos um novo link.</>}
        </Heading>
        {sent.mode === "register" && <p>Não chegou em alguns minutos? Confira a pasta de spam ou reenvie a confirmação.</p>}
        <div className="actions">
          <Link className="button primary" to={loginPath}>Voltar para entrar</Link>
          {sent.mode === "register" && <Link className="button" to={`/confirmar-email?returnTo=${returnTo}`}>Reenviar confirmação</Link>}
          {sent.mode === "forgot" && <button type="button" onClick={() => setSent(null)}>Enviar de novo</button>}
        </div>
      </AccessFrame>
    );
  }

  // Os dois indicadores vêm da mesma regra no banco; fechado, o cadastro mostra só o aviso e a saída.
  const registerClosed = !context.data?.registration_enabled || !context.data?.legal_ready;
  const resetUnavailable = mode === "reset" && !session;
  const formOpen = !resetUnavailable && (mode !== "register" || (!!context.data && !registerClosed));
  const emailField = (
    <Field label="Email">
      <input name="email" type="email" autoComplete="email" required maxLength={254} />
    </Field>
  );
  const titles = {
    register: "Crie sua conta",
    forgot: "Recupere seu acesso",
    reset: "Defina uma nova senha",
    confirm: "Confirme seu email",
  };
  return (
    <AccessFrame>
      <Heading title={titles[mode]} />
      {message && <Notice>{message}</Notice>}
      {resetUnavailable && (loading ? <Loading /> : <Notice>
        <p>Abra o link mais recente enviado por email para definir uma nova senha.</p>
        <Link className="button" to="/recuperar">Solicitar recuperação</Link>
      </Notice>)}
      {mode === "register" && (
        <QueryState query={context}>
          {registerClosed && (
            <Notice>
              {context.data?.legal_ready
                ? "O cadastro está indisponível nesta instalação."
                : "Os documentos legais ainda não foram publicados. O cadastro será liberado após essa configuração."}
            </Notice>
          )}
        </QueryState>
      )}
      {mode === "register" && formOpen && (
        <div className="signup-progress">
          <h2 ref={stepTitle} tabIndex={-1} aria-describedby={progress}>{step === 1 ? "Seus dados" : "Sua senha"}</h2>
          <p id={progress}>{`Etapa ${step} de 2`}</p>
          <span className="signup-bar" data-step={step} aria-hidden="true"><span /><span /></span>
        </div>
      )}
      {formOpen && <Form
        draft={false}
        className={mode === "register" ? "signup-form" : undefined}
        label={
          mode === "register" && step === 1 ? "Continuar" : {
            register: "Criar conta",
            forgot: "Solicitar recuperação",
            reset: "Salvar nova senha",
            confirm: "Reenviar confirmação",
          }[mode]
        }
        successMessage={mode === "reset" ? undefined : ""}
        secondaryAction={step === 2 && <button type="button" onClick={() => navigate(-1)}>Voltar</button>}
        // O Continuar conta como envio e zera o "não salvo"; depois dele, sair ainda perde o que foi digitado.
        dirty={username ? true : undefined}
        // Cada troca de etapa é uma entrada do histórico: o aviso do envio anterior fala de campos que saíram de vista.
        errorKey={mode === "register" ? route.key : undefined}
        onSave={async (data, form) => {
          const email = value(data, "email"),
            password = value(data, "password");
          // Continuar: o envio da etapa 1 só confere os campos à vista (os da etapa 2 ficam desabilitados) e avança.
          if (mode === "register" && step === 1) {
            navigate(route, { state: { signup: entry } });
            return;
          }
          // Desafio por resolver é recusa local, antes do try: nada chegou ao Auth, então a senha e o desafio ficam.
          const token = mode === "reset" ? undefined : captchaToken(data);
          const auth = client().auth;
          try {
            if (mode === "register") {
              if (
                !context.data?.registration_enabled ||
                !context.data?.legal_ready
              )
                throw new Error(
                  "Cadastro indisponível até a publicação dos documentos legais.",
                );
              const { error } = await auth.signUp({
                email,
                password,
                options: {
                  data: {
                    full_name: value(data, "full_name"),
                    phone: value(data, "phone"),
                    legal_version_ids: context.data.legal_versions.map(
                      (v) => v.id,
                    ),
                    marketing_opt_in: data.has("marketing"),
                  },
                  captchaToken: token,
                  emailRedirectTo:
                    location.origin +
                    "/auth/callback?returnTo=" +
                    encodeURIComponent(target),
                },
              });
              // Erro sobre o email volta à etapa 1, onde o campo está à vista, e só então aparece (a troca apaga o aviso anterior).
              // Só da etapa 2: se a pessoa já voltou pelo navegador durante o envio, outro voltar sairia do cadastro.
              if (["email_address_invalid", "email_address_not_authorized", "email_exists", "user_already_exists"].includes(error?.code ?? "")
                && shownStep.current === 2)
                await new Promise<void>((resolve) => {
                  backToData.current = resolve;
                  navigate(-1);
                });
              if (error) throw error;
            }
            if (mode === "forgot") {
              const { error } = await auth.resetPasswordForEmail(email, {
                captchaToken: token,
                redirectTo:
                  location.origin +
                  "/auth/callback?returnTo=/app/configuracoes?aba=seguranca",
              });
              if (error) throw error;
            }
            if (mode === "reset") {
              if (password !== value(data, "password_confirm"))
                throw new Error("As senhas precisam ser iguais.");
              const { error } = await auth.updateUser({ password });
              if (error) throw error;
              setMessage("Senha atualizada.");
              navigate(target, { replace: true });
            }
            if (mode === "confirm") {
              const { error } = await auth.resend({
                type: "signup",
                email,
                options: {
                  captchaToken: token,
                  emailRedirectTo:
                    location.origin +
                    "/auth/callback?returnTo=" +
                    encodeURIComponent(target),
                },
              });
              if (error) throw error;
            }
          } finally {
            if (mode !== "reset") resetCaptcha();
            form
              .querySelectorAll<HTMLInputElement>(
                "input[data-sensitive=password]",
              )
              .forEach((input) => (input.value = ""));
          }
          if (mode !== "reset") setSent({ mode, email });
        }}
      >
        {mode === "register" ? (
          <>
            <div ref={stepOne} hidden={step !== 1}>
              <div className="signup-pair">
                <Field label="Nome completo">
                  <input name="full_name" autoComplete="name" required maxLength={160} />
                </Field>
                <Field label="Telefone (opcional)">
                  <input name="phone" autoComplete="tel" type="tel" maxLength={32} />
                </Field>
              </div>
              {emailField}
            </div>
            <fieldset hidden={step !== 2} disabled={step !== 2}>
              {/* O gerenciador de senhas associa a senha nova ao email da etapa 1. */}
              <input type="email" autoComplete="username" value={username} readOnly hidden />
              <Password
                label="Senha"
                hint={passwordHint}
                name="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
              />
              <CheckField name="legal" required disabled={!context.data?.legal_ready}>
                Li e aceito os <Link to="/termos">Termos de uso</Link> e a{" "}
                <Link to="/privacidade">Política de privacidade</Link>.
              </CheckField>
              <label className="check">
                <input type="checkbox" name="marketing" />
                Quero receber comunicações de marketing (opcional).
              </label>
              {/* Montado só aqui, perto do botão, para o token não vencer na etapa 1. */}
              {step === 2 && <Captcha />}
            </fieldset>
          </>
        ) : mode === "reset" ? (
          <>
            <Password
              label="Senha"
              hint={passwordHint}
              name="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
            />
            <Password
              label="Confirme a nova senha"
              name="password_confirm"
              autoComplete="new-password"
              required
              minLength={12}
            />
          </>
        ) : (
          <>
            {emailField}
            <Captcha />
          </>
        )}
      </Form>}
      {mode === "register" && formOpen ? step === 1 && (
        <p className="login-signup">
          Já tem conta?{" "}
          <Link className="text-action" to={loginPath}>Entrar</Link>
        </p>
      ) : (
        <nav className="access-links">
          <Link to={loginPath}>Voltar para entrar</Link>
        </nav>
      )}
    </AccessFrame>
  );
}
export function Callback() {
  const navigate = useNavigate(),
    [params] = useSearchParams(),
    [error, setError] = useState("");
  const recovery = isRecoveryLink || params.get("type") === "recovery";
  const confirmation = ["signup", "email"].includes(params.get("type") ?? "");
  const returnTo = encodeURIComponent(internalPath(params.get("returnTo")));
  useEffect(() => {
    let alive = true;
    async function complete() {
      try {
        const error = params.get("error_description");
        if (error)
          throw new Error(
            "O link de autenticação expirou ou é inválido. Solicite um novo link.",
          );
        const code = params.get("code");
        if (code) {
          const { error } = await client().auth.exchangeCodeForSession(code);
          if (error) throw error;
        }
        const { data, error: sessionError } = await client().auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session)
          throw new Error(
            "Não foi possível confirmar a sessão. Solicite um novo link.",
          );
        if (alive)
          navigate(
            isRecoveryLink || params.get("type") === "recovery"
              ? "/redefinir-senha"
              : internalPath(params.get("returnTo")),
            { replace: true },
          );
      } catch {
        if (alive)
          setError(
            "O link está inválido ou expirou. Solicite novamente a confirmação ou a recuperação.",
          );
      }
    }
    void complete();
    return () => {
      alive = false;
    };
  }, []);
  return (
    <AccessFrame>
      <Heading title={error ? "Link expirado ou inválido" : "Confirmando seu acesso"} />
      {error ? (
        <Notice error>
          <p>{error}</p>
          <div className="actions">
            {!recovery && <Link className="button" to={`/confirmar-email?returnTo=${returnTo}`}>Reenviar confirmação</Link>}
            {!confirmation && <Link className="button" to={`/recuperar?returnTo=${returnTo}`}>Solicitar recuperação</Link>}
          </div>
        </Notice>
      ) : (
        <p role="status">Aguarde a confirmação da sua sessão…</p>
      )}
    </AccessFrame>
  );
}
export type OnboardingQuestion = {
  id: string;
  key: string;
  label: string;
  type: "text" | "select" | "textarea";
  options: string[];
  required: boolean;
  active: boolean;
  order_index: number;
};
export const companyKeys = [
  "name",
  "segment",
  "role",
  "size",
  "stage",
  "revenue_range",
  "acquisition",
  "product_description",
] as const;

function OnboardingChoices({
  question,
  current,
  required,
}: {
  question: OnboardingQuestion;
  current: string;
  required: boolean;
}) {
  const id = useId();
  const [invalid, setInvalid] = useState(false);
  const options = [...new Set(question.options)];
  const Icon = { role: Briefcase, size: Users, stage: TrendingUp }[
    question.key
  ];
  const selected = options.includes(current) ? current : "";
  return (
    <fieldset
      className="student-onboarding-choice"
      data-question={question.key}
      aria-describedby={required ? id + "-hint" : undefined}
      onInvalid={() => setInvalid(true)}
      onChange={() => setInvalid(false)}
    >
      <legend>{question.label}</legend>
      {required && (
        <small
          id={id + "-hint"}
          className={invalid ? "field-error" : undefined}
        >
          {invalid
            ? "Selecione uma opção para continuar."
            : "Resposta obrigatória"}
        </small>
      )}
      <div className="student-onboarding-options">
        {(required ? options : [...options, ""]).map((option) => (
          <label key={option}>
            <input
              type="radio"
              name={"company_" + question.key}
              value={option}
              defaultChecked={selected === option}
              required={required}
            />
            <span>
              {Icon && <Icon size={16} aria-hidden="true" />}
              {option || "Sem resposta"}
              <Check
                className="student-onboarding-check"
                size={14}
                aria-hidden="true"
              />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CompanyFields({
  company = {},
  choiceCards = false,
}: {
  company?: Record<string, unknown>;
  choiceCards?: boolean;
}) {
  const boot = useBootstrap(),
    questions =
      (boot.data?.settings.onboarding_questions as
        | OnboardingQuestion[]
        | undefined) ?? [],
    onboarding = boot.data?.settings.onboarding as
      | { company_required?: boolean; company_label?: string }
      | undefined,
    companyRequired = onboarding?.company_required === true,
    hasName = questions.some(
      (question) => question.active && question.key === "name",
    );
  return (
    <>
      {companyRequired && !hasName && (
        <Field
          label={onboarding?.company_label || "Nome da empresa"}
          hint="Resposta obrigatória"
        >
          <input
            name="company_name"
            required
            defaultValue={String(company.name ?? "")}
            maxLength={500}
          />
        </Field>
      )}
      {questions
        .filter(
          (q) =>
            q.active &&
            companyKeys.includes(q.key as (typeof companyKeys)[number]),
        )
        .sort((a, b) => a.order_index - b.order_index)
        .map((question) =>
          choiceCards &&
          question.type === "select" &&
          question.options.length > 0 &&
          question.options.length <= 8 ? (
            <OnboardingChoices
              key={question.id}
              question={question}
              current={String(company[question.key] ?? "")}
              required={
                question.required ||
                (question.key === "name" && companyRequired)
              }
            />
          ) : (
            <Field
              key={question.id}
              label={
                question.label +
                (!choiceCards && (question.required ||
                (question.key === "name" && companyRequired))
                  ? " *"
                  : "")
              }
              hint={
                question.required ||
                (question.key === "name" && companyRequired)
                  ? "Resposta obrigatória"
                  : undefined
              }
            >
              {question.type === "select" ? (
                <select
                  name={"company_" + question.key}
                  required={
                    question.required ||
                    (question.key === "name" && companyRequired)
                  }
                  defaultValue={String(company[question.key] ?? "")}
                >
                  <option value="">Selecione</option>
                  {question.options.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              ) : question.type === "textarea" ? (
                <textarea
                  name={"company_" + question.key}
                  required={
                    question.required ||
                    (question.key === "name" && companyRequired)
                  }
                  maxLength={1000}
                  defaultValue={String(company[question.key] ?? "")}
                />
              ) : (
                <input
                  name={"company_" + question.key}
                  required={
                    question.required ||
                    (question.key === "name" && companyRequired)
                  }
                  maxLength={500}
                  defaultValue={String(company[question.key] ?? "")}
                />
              )}
            </Field>
          ),
        )}
      {!companyRequired && !questions.some((q) => q.active) && (
        <Notice>Não há perguntas sobre a empresa.</Notice>
      )}
    </>
  );
}
export const companyData = (data: FormData) =>
  Object.fromEntries(
    companyKeys
      .filter((key) => data.has("company_" + key))
      .map((key) => [key, value(data, "company_" + key)]),
  );
export function Onboarding() {
  const boot = useBootstrap(),
    navigate = useNavigate(),
    [params] = useSearchParams();
  // Como no shell, o tema do perfil vai para a raiz e a moldura o herda: um data-theme próprio aqui divergia da raiz.
  useProfileTheme(boot.data?.profile.theme, boot.data?.profile.id);
  return (
    <div className="student-onboarding">
      <PublicFrame>
        <div className="student-onboarding-content">
          <QueryState query={boot}>
            {boot.data && (
              <Form
                label="Concluir e continuar"
                onSave={async (data) => {
                  await rpc<Profile>("app_profile", {
                    p_data: {
                      full_name: value(data, "full_name"),
                      company: companyData(data),
                      onboarding_complete: true,
                    },
                  });
                  await cache.invalidateQueries({ queryKey: ["bootstrap"] });
                  navigate(internalPath(params.get("returnTo")), {
                    replace: true,
                  });
                }}
              >
                <div className="student-onboarding-questions">
                  <Heading title="Complete seu perfil">
                    Preencha os campos abaixo para acessar sua área de membros.
                  </Heading>
                  <Field label="Nome completo" hint="Resposta obrigatória">
                    <input
                      name="full_name"
                      autoComplete="name"
                      required
                      defaultValue={boot.data.profile.full_name}
                      maxLength={160}
                    />
                  </Field>
                  <CompanyFields
                    company={boot.data.profile.company}
                    choiceCards
                  />
                </div>
                <aside className="student-onboarding-guide">
                  <ListChecks size={22} aria-hidden="true" />
                  <h2>Antes de continuar</h2>
                  <p>
                    Preencha os campos obrigatórios e selecione a opção que
                    melhor descreve sua empresa.
                  </p>
                  <p>
                    Você pode atualizar as respostas em Configurações, na aba
                    Sua empresa.
                  </p>
                </aside>
              </Form>
            )}
          </QueryState>
          <Action run={signOut}>Sair e usar outra conta</Action>
        </div>
      </PublicFrame>
    </div>
  );
}
export function Legal({ kind }: { kind: "terms" | "privacy" }) {
  const context = useRpc<PublicContext>("app_public_context"),
    docs =
      context.data?.legal_versions.filter(
        (doc) =>
          doc.kind === kind ||
          doc.kind === (kind === "terms" ? "termos" : "privacidade"),
      ) ?? [];
  return (
    <PublicFrame>
      <div className="reading">
        <Heading
          title={kind === "terms" ? "Termos de uso" : "Política de privacidade"}
        />
        <QueryState query={context}>
          {docs.length ? (
            docs.map((doc) => (
              <article key={doc.id}>
                <h2>{doc.title ?? `Versão ${doc.version ?? ""}`}</h2>
                <div className="prose">{doc.body}</div>
              </article>
            ))
          ) : (
            <Notice>
              A equipe responsável ainda precisa publicar este documento. O cadastro
              e o pagamento só ficam disponíveis após a publicação dos documentos legais.
            </Notice>
          )}
        </QueryState>
      </div>
    </PublicFrame>
  );
}
