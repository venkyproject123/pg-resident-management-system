import { useEffect, useRef, useState } from "react";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const apiUrl = (path) => `${API_BASE_URL}${path}`;
const RESIDENTS_API = "/api/residents";
const formatCurrency = (amount) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
}).format(amount || 0);
const emptyForm = {
  name: "",
  fatherName: "",
  mobileNumber: "",
  roomNumber: "",
  sharing: "",
  rent: "",
  advanceAmount: "",
  joiningDate: "",
  permanentAddress: "",
  companyAddress: ""
};

function encodeBasicCredentials(credentials) {
  const bytes = new TextEncoder().encode(`${credentials.username}:${credentials.password}`);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function authorizationValue(credentials) {
  return credentials?.accessToken
    ? `Bearer ${credentials.accessToken}`
    : `Basic ${encodeBasicCredentials(credentials)}`;
}

function SecretInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="secret-input-wrap">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        className="secret-visibility-toggle"
        aria-label={visible ? "Hide value" : "Show value"}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c5 0 8.5 4 9.5 7-.4 1.1-1.2 2.3-2.3 3.3M6.2 6.2C4.2 7.5 2.9 9.3 2.5 12c.6 1.8 3.8 7 9.5 7 1.1 0 2.1-.2 3-.5" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="2.5" /></svg>
        )}
      </button>
    </span>
  );
}

function ResidentAvatar({ resident, credentials, className = "avatar" }) {
  const [photoUrl, setPhotoUrl] = useState("");
  const photoAvailable = Boolean(resident?.hasPhoto || resident?.photoAvailable);
  useEffect(() => {
    if (!photoAvailable || !credentials) {
      setPhotoUrl("");
      return undefined;
    }
    let active = true;
    let objectUrl = "";
    fetch(apiUrl(`${RESIDENTS_API}/${resident.id}/photo`), {
      headers: { Authorization: authorizationValue(credentials) },
      cache: "no-store"
    }).then((response) => {
      if (!response.ok) throw new Error("Photo unavailable");
      return response.blob();
    }).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setPhotoUrl(objectUrl);
    }).catch(() => { if (active) setPhotoUrl(""); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [resident?.id, photoAvailable, credentials]);
  return photoUrl
    ? <img className={className} src={photoUrl} alt={`${resident.name} profile`} />
    : <span className={className} aria-label={`${resident.name} profile`}>{resident.name.trim().charAt(0).toUpperCase()}</span>;
}

function OwnerAvatar({ profile, credentials, version = 0, className = "owner-profile-avatar" }) {
  const [photoUrl, setPhotoUrl] = useState("");
  useEffect(() => {
    if (!profile?.hasProfilePhoto || !credentials) {
      setPhotoUrl("");
      return undefined;
    }
    let active = true;
    let objectUrl = "";
    fetch(apiUrl("/api/owner/profile/photo"), {
      headers: { Authorization: authorizationValue(credentials) },
      cache: "no-store"
    }).then((response) => {
      if (!response.ok) throw new Error("Owner profile photo unavailable");
      return response.blob();
    }).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setPhotoUrl(objectUrl);
    }).catch(() => { if (active) setPhotoUrl(""); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [profile?.hasProfilePhoto, credentials, version]);
  const initials = (profile?.ownerName || profile?.username || "O")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((namePart) => namePart.charAt(0).toUpperCase())
    .join("");
  return photoUrl
    ? <img className={className} src={photoUrl} alt={`${profile?.ownerName || "Owner"} profile`} />
    : <span className={className} aria-label={`${profile?.ownerName || "Owner"} profile`}>{initials}</span>;
}

async function request(
  path,
  credentials,
  options = {},
  unauthorizedMessage = "Sign-in failed. Check your email and password."
) {
  const response = await fetch(apiUrl(path), {
    ...options,
    headers: {
      Authorization: authorizationValue(credentials),
    ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });

  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body.detail || body.message || body.error || "";
    } catch {
      detail = "";
    }
    if (response.status === 401) {
      const authenticationError = new Error(unauthorizedMessage);
      authenticationError.status = response.status;
      throw authenticationError;
    }
    if (response.status === 404) {
      const notFoundError = new Error("That resident could not be found.");
      notFoundError.status = response.status;
      throw notFoundError;
    }
    const requestError = new Error(detail || (response.status === 409
      ? "This email address or mobile number is already registered. Sign in, or use a different email and mobile number."
      : `Request failed (${response.status}). Check the submitted values and try again.`));
    requestError.status = response.status;
    throw requestError;
  }

  if (response.status === 204) return null;
  return response.json();
}

async function publicRequest(path, body) {
  const response = await fetch(apiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    let detail = "";
    try {
      const result = await response.json();
      detail = result.detail || result.message || "";
    } catch {
      detail = "";
    }
    const requestError = new Error(detail || (response.status === 409
      ? "This email address or mobile number is already registered. Sign in, or use a different email and mobile number."
      : `Request failed (${response.status}).`));
    requestError.status = response.status;
    throw requestError;
  }
  return response.status === 204 || response.status === 202 || response.status === 201
    ? null
    : response.json();
}

function residentToForm(resident) {
  return {
    name: resident.name,
    fatherName: resident.fatherName,
    mobileNumber: resident.mobileNumber?.replace(/^\+91/, "") || "",
    roomNumber: resident.roomNumber,
    sharing: resident.sharing ? String(resident.sharing) : "",
    rent: String(resident.rent),
    advanceAmount: String(resident.advanceAmount),
    joiningDate: resident.joiningDate,
    permanentAddress: resident.permanentAddress,
    companyAddress: resident.companyAddress
  };
}

function sharingLabel(sharing) {
  return `${sharing} sharing`;
}

function getCurrentPaymentPeriod() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function readSavedSession() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("haven-auth-session") || "null");
    if (
      saved?.credentials?.username
      && saved.credentials.password
      && ["owner", "admin"].includes(saved.type)
    ) {
      return saved;
    }
  } catch {
    return null;
  }
  return null;
}

function readSavedDashboardView() {
  try {
    const view = sessionStorage.getItem("haven-dashboard-view");
    return ["OVERVIEW", "TENANTS", "BEDS", "PAYMENTS"].includes(view) ? view : "OVERVIEW";
  } catch {
    return "OVERVIEW";
  }
}

function saveAuthSession(type, credentials) {
  try {
    sessionStorage.setItem("haven-auth-session", JSON.stringify({ type, credentials }));
    return true;
  } catch {
    return false;
  }
}

function SharingSelector({ value, onChange, label = "Sharing size" }) {
  return (
    <fieldset className="occupancy-field sharing-field">
      <legend>{label}</legend>
      <div className="occupancy-segmented sharing-segmented" role="group" aria-label={label}>
        {[1, 2, 3, 4].map((sharing) => (
          <button
            type="button"
            className={String(value) === String(sharing) ? "selected" : ""}
            aria-pressed={String(value) === String(sharing)}
            key={sharing}
            onClick={() => onChange(String(sharing))}
          >{sharing} Share</button>
        ))}
      </div>
    </fieldset>
  );
}

function App() {
  const [selectedPaymentPeriod, setSelectedPaymentPeriod] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const currentMonthName = new Date()
    .toLocaleString(undefined, { month: "long" });
  const [savedSession] = useState(readSavedSession);
  const [credentials, setCredentials] = useState(
    savedSession?.type === "owner" ? savedSession.credentials : null
  );
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [recoveryForm, setRecoveryForm] = useState({
    recoveryId: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [generatedRecoveryId, setGeneratedRecoveryId] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileEditing, setProfileEditing] = useState(false);
  const [profilePhotoVersion, setProfilePhotoVersion] = useState(0);
  const profilePhotoInput = useRef(null);
  const [profileEditForm, setProfileEditForm] = useState({
    ownerName: "",
    mobileNumber: "",
    pgName: "",
    propertyType: "",
    locality: "",
    city: ""
  });
  const [adminCredentials, setAdminCredentials] = useState(
    savedSession?.type === "admin" ? savedSession.credentials : null
  );
  const [adminLoginForm, setAdminLoginForm] = useState({ email: "", password: "" });
  const [adminRecoveryForm, setAdminRecoveryForm] = useState({
    email: "",
    recoveryId: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [pendingOwners, setPendingOwners] = useState([]);
  const [approvedOwners, setApprovedOwners] = useState([]);
  const [authMode, setAuthMode] = useState("LANDING");
  const [setupForm, setSetupForm] = useState({
    ownerName: "",
    mobileNumber: "",
    email: "",
    pgName: "",
    propertyType: "",
    locality: "",
    city: "",
    password: "",
    confirmPassword: ""
  });
  const [registrationSuccessPgName, setRegistrationSuccessPgName] = useState("");
  const [registrationCredentials, setRegistrationCredentials] = useState(null);
  const [profileForm, setProfileForm] = useState({
    username: "",
    pgName: "",
    location: "",
    mobileNumber: "",
    ownerName: "",
    propertyType: "",
    locality: "",
    city: ""
  });
  const [residentPage, setResidentPage] = useState({
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true
  });
  const [residentPageIndex, setResidentPageIndex] = useState(0);
  const [dashboardSummary, setDashboardSummary] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [residentLoading, setResidentLoading] = useState(false);
  const [monthlyPaymentsLoading, setMonthlyPaymentsLoading] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [roomForm, setRoomForm] = useState({ roomNumber: "", sharing: "" });
  const [monthlyPaymentReport, setMonthlyPaymentReport] = useState(null);
  const [pendingPaymentSearchText, setPendingPaymentSearchText] = useState("");
  const [dashboardView, setDashboardView] = useState(readSavedDashboardView);
  const [searchText, setSearchText] = useState("");
  const [roomSearchText, setRoomSearchText] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("ACTIVE");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setError("");
  }, [authMode]);
  const [loading, setLoading] = useState(false);
  const [authRestoring, setAuthRestoring] = useState(Boolean(savedSession));
  const [photoFile, setPhotoFile] = useState(null);
  const [identityProofFile, setIdentityProofFile] = useState(null);
  const [documentPreview, setDocumentPreview] = useState(null);
  const [documentError, setDocumentError] = useState("");
  const [viewerResident, setViewerResident] = useState(null);
  const [residentDetails, setResidentDetails] = useState(null);
  const [residentDetailsLoading, setResidentDetailsLoading] = useState(false);
  const [residentTrendYear, setResidentTrendYear] = useState(new Date().getFullYear());
  const [residentTrendPayments, setResidentTrendPayments] = useState([]);
  const [rentPaymentResident, setRentPaymentResident] = useState(null);
  const [rentPaymentYear, setRentPaymentYear] = useState(new Date().getFullYear());
  const [rentPayments, setRentPayments] = useState([]);
  const [paymentDraft, setPaymentDraft] = useState(null);
  const photoInput = useRef(null);
  const identityProofInput = useRef(null);

  useEffect(() => {
    if (!["OVERVIEW", "TENANTS", "BEDS", "PAYMENTS"].includes(dashboardView)) return;
    try {
      sessionStorage.setItem("haven-dashboard-view", dashboardView);
    } catch {
      setError("Your browser could not save the current dashboard section for refresh.");
    }
  }, [dashboardView]);

  async function openResidentDetails(resident) {
    setResidentDetails(resident);
    setResidentDetailsLoading(true);
    setResidentTrendPayments([]);
    setError("");
    const joiningYear = Number(resident.joiningDate?.slice(0, 4)) || new Date().getFullYear();
    const year = Math.max(new Date().getFullYear(), joiningYear);
    setResidentTrendYear(year);
    try {
      const [details, payments] = await Promise.all([
        request(`${RESIDENTS_API}/${resident.id}`, credentials),
        request(`${RESIDENTS_API}/${resident.id}/rent-payments?year=${year}`, credentials)
      ]);
      setResidentDetails(details);
      setResidentTrendPayments(payments);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setResidentDetailsLoading(false);
    }
  }

  async function changeResidentTrendYear(year) {
    if (!residentDetails) return;
    setResidentDetailsLoading(true);
    setError("");
    try {
      const payments = await request(
        `${RESIDENTS_API}/${residentDetails.id}/rent-payments?year=${year}`,
        credentials
      );
      setResidentTrendYear(year);
      setResidentTrendPayments(payments);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setResidentDetailsLoading(false);
    }
  }

  useEffect(() => {
    if (!credentials) return undefined;

    const currentDashboardView = () => {
      try {
        const savedView = sessionStorage.getItem("haven-dashboard-view");
        return ["OVERVIEW", "TENANTS", "BEDS", "PAYMENTS"].includes(savedView) ? savedView : "OVERVIEW";
      } catch {
        return "OVERVIEW";
      }
    };
    const keepDashboardOpen = (event) => {
      if (event.state?.havenDashboard) {
        const view = event.state.dashboardView;
        if (["OVERVIEW", "TENANTS", "BEDS", "PAYMENTS", "RECORD_PAYMENT"].includes(view)) {
          setDashboardView(view);
        }
      } else {
        window.history.pushState(
          { havenDashboard: true, dashboardView: currentDashboardView() },
          "",
          window.location.href
        );
      }
      setFormOpen(false);
      setForm(emptyForm);
      setEditingId(null);
      setPhotoFile(null);
      setIdentityProofFile(null);
      setRentPaymentResident(
        event.state?.havenDashboard && event.state.dashboardView === "RECORD_PAYMENT"
          ? event.state.paymentResident || null
          : null
      );
      setPaymentDraft(null);
      setResidentDetails(null);
      setViewerResident(null);
      setDocumentPreview(null);
      setDocumentError("");
      setError("");
    };

    window.history.pushState(
      { havenDashboard: true, dashboardView: currentDashboardView() },
      "",
      window.location.href
    );
    window.addEventListener("popstate", keepDashboardOpen);
    return () => window.removeEventListener("popstate", keepDashboardOpen);
  }, [credentials]);

  useEffect(() => {
    if (credentials || adminCredentials) return undefined;

    const currentState = window.history.state || {};
    if (!currentState.havenAuthRoot) {
      window.history.replaceState(
        { ...currentState, havenAuthRoot: true, havenAuthMode: "LANDING" },
        "",
        window.location.href
      );
    }

    const restoreAuthMode = (event) => {
      setAuthMode(event.state?.havenAuthMode || "LANDING");
      setError("");
      setNotice("");
    };
    window.addEventListener("popstate", restoreAuthMode);
    return () => window.removeEventListener("popstate", restoreAuthMode);
  }, [credentials, adminCredentials]);

  useEffect(() => {
    if (credentials || adminCredentials || authMode === "LANDING") return;
    if (window.history.state?.havenAuthMode === authMode) return;
    window.history.pushState(
      { ...(window.history.state || {}), havenAuthRoot: true, havenAuthMode: authMode },
      "",
      window.location.href
    );
  }, [authMode, credentials, adminCredentials]);

  useEffect(() => {
    if (!residentDetails) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setResidentDetails(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [residentDetails]);

  useEffect(() => {
    return () => {
      if (documentPreview?.url) URL.revokeObjectURL(documentPreview.url);
    };
  }, [documentPreview]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeoutId = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [notice]);

  const residents = residentPage.content;

  useEffect(() => {
    if (savedSession) {
      let mounted = true;
      setLoading(true);
      const restoreSession = async () => {
        try {
          if (savedSession.type === "owner") {
            const profile = await request("/api/owner/profile", savedSession.credentials);
            if (!mounted) return;
            setProfileForm({
              username: profile.username,
              pgName: profile.pgName,
              location: profile.location || "",
              mobileNumber: profile.mobileNumber?.replace(/^\+91/, "") || "",
              ownerName: profile.ownerName || "",
              propertyType: profile.propertyType || "",
              locality: profile.locality || "",
              city: profile.city || "",
              hasProfilePhoto: Boolean(profile.hasProfilePhoto)
            });
          } else {
            const overview = await request(
              "/api/admin/owners",
              savedSession.credentials,
              {},
              "Admin authentication failed. Please sign in again."
            );
            if (!mounted) return;
            setPendingOwners(overview.pending);
            setApprovedOwners(overview.approved);
          }
        } catch (requestError) {
          if (requestError.status === 401 || requestError.status === 403) {
            sessionStorage.removeItem("haven-auth-session");
          }
          if (mounted) {
            setCredentials(null);
            setAdminCredentials(null);
            setError(requestError.status === 401 || requestError.status === 403
              ? "Your session expired. Please sign in again."
              : `Could not restore your session. Check your connection and sign in again. ${requestError.message}`);
          }
        } finally {
          if (mounted) {
            setLoading(false);
            setAuthRestoring(false);
          }
        }
      };
      restoreSession();
      return () => { mounted = false; };
    }

    return undefined;
  }, []);

  useEffect(() => {
    if (!credentials) return undefined;
    let active = true;
    const [year, month] = getCurrentPaymentPeriod().split("-").map(Number);
    setDashboardLoading(true);
    request(`${RESIDENTS_API}/dashboard?year=${year}&month=${month}`, credentials)
      .then((summary) => {
        if (!active) return;
        setDashboardSummary(summary);
        setRooms(summary.rooms);
      }).catch((requestError) => {
        if (active) setError(requestError.message);
      }).finally(() => {
        if (active) setDashboardLoading(false);
      });
    return () => { active = false; };
  }, [credentials]);

  useEffect(() => {
    if (!credentials) return undefined;
    let active = true;
    setResidentLoading(true);
    const timeoutId = window.setTimeout(async () => {
      const params = new URLSearchParams({
        page: String(residentPageIndex),
        size: "20",
        status: selectedStatus
      });
      if (searchText.trim()) params.set("keyword", searchText.trim());
      try {
        const page = await request(`${RESIDENTS_API}/page?${params}`, credentials);
        if (!active) return;
        if (page.content.length === 0 && page.page > 0 && page.page >= page.totalPages) {
          setResidentPageIndex(page.page - 1);
          return;
        }
        setResidentPage(page);
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setResidentLoading(false);
      }
    }, searchText.trim() ? 300 : 0);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [credentials, residentPageIndex, searchText, selectedStatus]);

  useEffect(() => {
    if (!credentials || dashboardView !== "PAYMENTS") return undefined;
    let active = true;
    const [year, month] = selectedPaymentPeriod.split("-").map(Number);
    setMonthlyPaymentsLoading(true);
    setMonthlyPaymentReport(null);
    request(`${RESIDENTS_API}/monthly-payments?year=${year}&month=${month}`, credentials)
      .then((report) => {
        if (active) setMonthlyPaymentReport(report);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setMonthlyPaymentsLoading(false);
      });
    return () => { active = false; };
  }, [credentials, dashboardView, selectedPaymentPeriod]);

  useEffect(() => {
    if (authMode !== "REGISTRATION_SUCCESS" || !registrationCredentials) return undefined;

    let stopped = false;
    let timeoutId;
    const checkApproval = async () => {
      try {
        const response = await fetch(apiUrl("/api/owner/profile"), {
          headers: {
            Authorization: `Basic ${encodeBasicCredentials(registrationCredentials)}`
          },
          cache: "no-store"
        });
        if (stopped) return;
        if (response.ok) {
          setAuthMode("LOGIN");
          setError("");
          setLoginForm({
            username: registrationCredentials.username,
            password: registrationCredentials.password
          });
          setNotice("Your registration is approved. You can now sign in.");
          setRegistrationCredentials(null);
          return;
        }
        if (response.status === 401) {
          setError("");
        } else {
          setError(`Could not check approval status (${response.status}). We’ll try again shortly.`);
        }
      } catch {
        if (!stopped) setError("Could not check approval status. Check your connection; we’ll try again shortly.");
      }
      if (!stopped) timeoutId = window.setTimeout(checkApproval, 4000);
    };

    checkApproval();
    return () => {
      stopped = true;
      window.clearTimeout(timeoutId);
    };
  }, [authMode, registrationCredentials]);

  async function loadResidents(owner, page = residentPageIndex, keyword = searchText, status = selectedStatus) {
    const params = new URLSearchParams({
      page: String(page),
      size: "20",
      status
    });
    if (keyword.trim()) params.set("keyword", keyword.trim());
    const result = await request(`${RESIDENTS_API}/page?${params}`, owner);
    setResidentPage(result);
    setResidentPageIndex(
      result.content.length === 0 && result.page > 0 && result.page >= result.totalPages
        ? result.page - 1
        : result.page
    );
    return result;
  }

  async function loadDashboard(owner, period = getCurrentPaymentPeriod()) {
    const [year, month] = period.split("-").map(Number);
    const summary = await request(`${RESIDENTS_API}/dashboard?year=${year}&month=${month}`, owner);
    setDashboardSummary(summary);
    setRooms(summary.rooms);
  }

  async function loadMonthlyPayments(owner, period = selectedPaymentPeriod) {
    const [year, month] = period.split("-").map(Number);
    const report = await request(`${RESIDENTS_API}/monthly-payments?year=${year}&month=${month}`, owner);
    setMonthlyPaymentReport(report);
  }

  async function refreshOwnerData(owner) {
    await Promise.all([
      loadDashboard(owner),
      loadResidents(owner),
      dashboardView === "PAYMENTS" ? loadMonthlyPayments(owner) : Promise.resolve()
    ]);
  }

  async function handleLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const ownerCredentials = {
      ...loginForm,
      username: loginForm.username.trim().toLowerCase()
    };
    try {
      const profile = await request("/api/owner/profile", ownerCredentials);
      setProfileForm({
        username: profile.username,
        pgName: profile.pgName,
        location: profile.location || "",
        mobileNumber: profile.mobileNumber?.replace(/^\+91/, "") || "",
        ownerName: profile.ownerName || "",
        propertyType: profile.propertyType || "",
        locality: profile.locality || "",
        city: profile.city || "",
        hasProfilePhoto: Boolean(profile.hasProfilePhoto)
      });
      const sessionSaved = saveAuthSession("owner", ownerCredentials);
      setCredentials(ownerCredentials);
      setNotice(sessionSaved ? "" : "Signed in, but this browser cannot preserve your session after refresh.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function openOwnerProfile() {
    setProfileEditForm({
      ownerName: profileForm.ownerName || "",
      mobileNumber: profileForm.mobileNumber?.replace(/^\+91/, "") || "",
      pgName: profileForm.pgName || "",
      propertyType: profileForm.propertyType || "",
      locality: profileForm.locality || "",
      city: profileForm.city || ""
    });
    setProfileOpen(true);
    setProfileEditing(false);
    setError("");
    setNotice("");
  }

  function startProfileEdit() {
    setProfileEditForm({
      ownerName: profileForm.ownerName || "",
      mobileNumber: profileForm.mobileNumber?.replace(/^\+91/, "") || "",
      pgName: profileForm.pgName || "",
      propertyType: profileForm.propertyType || "",
      locality: profileForm.locality || "",
      city: profileForm.city || ""
    });
    setProfileEditing(true);
    setError("");
    setNotice("");
  }

  async function handleProfileUpdate(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const profile = await request(
        "/api/owner/profile",
        credentials,
        {
          method: "PUT",
          body: JSON.stringify({
            ...profileEditForm,
            ownerName: profileEditForm.ownerName.trim(),
            mobileNumber: profileEditForm.mobileNumber,
            pgName: profileEditForm.pgName.trim(),
            locality: profileEditForm.locality.trim(),
            city: profileEditForm.city.trim()
          })
        }
      );
      setProfileForm({
        ...profile,
        mobileNumber: profile.mobileNumber?.replace(/^\+91/, "") || ""
      });
      setProfileEditing(false);
      setNotice("Your profile has been updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleOwnerPhotoUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setError("Choose a JPEG or PNG profile photo.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Choose a profile photo smaller than 5 MB.");
      event.target.value = "";
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("file", file);
      await request("/api/owner/profile/photo", credentials, { method: "POST", body });
      setProfileForm((profile) => ({ ...profile, hasProfilePhoto: true }));
      setProfilePhotoVersion((version) => version + 1);
      setNotice("Your profile photo has been updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  async function handlePasswordReset(event) {
    event.preventDefault();
    if (recoveryForm.newPassword.length < 12) {
      setError("Use a password with at least 12 characters.");
      return;
    }
    if (recoveryForm.newPassword !== recoveryForm.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await publicRequest("/api/owner/password-recovery/reset", {
        recoveryId: recoveryForm.recoveryId,
        newPassword: recoveryForm.newPassword,
        confirmPassword: recoveryForm.confirmPassword
      });
      setRecoveryForm({ recoveryId: "", newPassword: "", confirmPassword: "" });
      setAuthMode("LOGIN");
      setNotice("Your password has been changed. Sign in with your new password.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSetupOwner(event) {
    event.preventDefault();
    if (!setupForm.propertyType) {
      setError("Choose an occupancy type.");
      return;
    }
    if (setupForm.password.length < 12) {
      setError("You need to enter a password with at least 12 characters.");
      return;
    }
    if (setupForm.password !== setupForm.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const normalizedEmail = setupForm.email.trim().toLowerCase();
      await publicRequest("/api/owner/setup", {
        ownerName: setupForm.ownerName.trim(),
        mobileNumber: setupForm.mobileNumber,
        email: normalizedEmail,
        pgName: setupForm.pgName.trim(),
        propertyType: setupForm.propertyType,
        locality: setupForm.locality.trim(),
        city: setupForm.city.trim(),
        password: setupForm.password
      });
      setRegistrationSuccessPgName(setupForm.ownerName.trim());
      setRegistrationCredentials({ username: normalizedEmail, password: setupForm.password });
      setSetupForm({
        ownerName: "",
        mobileNumber: "",
        email: "",
        pgName: "",
        propertyType: "",
        locality: "",
        city: "",
        password: "",
        confirmPassword: ""
      });
      setAuthMode("REGISTRATION_SUCCESS");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminLogin(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    const adminCredentialsInput = {
      username: adminLoginForm.email.trim().toLowerCase(),
      password: adminLoginForm.password
    };
    try {
      const overview = await request(
        "/api/admin/owners",
        adminCredentialsInput,
        {},
        "Admin sign-in failed. Check the email and password."
      );
      setPendingOwners(overview.pending);
      setApprovedOwners(overview.approved);
      const sessionSaved = saveAuthSession("admin", adminCredentialsInput);
      setAdminCredentials(adminCredentialsInput);
      setNotice(sessionSaved ? "" : "Signed in, but this browser cannot preserve your session after refresh.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminRecoveryRequest(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await publicRequest("/api/admin/password-recovery/request", {
        email: adminRecoveryForm.email.trim().toLowerCase()
      });
      setNotice("If the email matches the admin account, a recovery ID was generated. Retrieve it from the protected backend logs.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminPasswordReset(event) {
    event.preventDefault();
    if (adminRecoveryForm.newPassword.length < 12) {
      setError("Use a password with at least 12 characters.");
      return;
    }
    if (adminRecoveryForm.newPassword !== adminRecoveryForm.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await publicRequest("/api/admin/password-recovery/reset", {
        email: adminRecoveryForm.email.trim().toLowerCase(),
        recoveryId: adminRecoveryForm.recoveryId,
        newPassword: adminRecoveryForm.newPassword
      });
      setAdminLoginForm({ email: adminRecoveryForm.email.trim().toLowerCase(), password: "" });
      setAdminRecoveryForm({ email: "", recoveryId: "", newPassword: "", confirmPassword: "" });
      setAuthMode("ADMIN_LOGIN");
      setNotice("Your admin password has been changed. Sign in with your new password.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshAdminOwners() {
    const overview = await request(
      "/api/admin/owners",
      adminCredentials,
      {},
      "Admin authentication failed. Please sign in again."
    );
    setPendingOwners(overview.pending);
    setApprovedOwners(overview.approved);
  }

  async function handleAdminRefresh() {
    setLoading(true);
    setError("");
    try {
      await refreshAdminOwners();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function approveOwner(ownerId) {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(
        `/api/admin/owners/${ownerId}/approve`,
        adminCredentials,
        { method: "PUT" },
        "Admin authentication failed. Please sign in again."
      );
      const approvedOwner = pendingOwners.find((owner) => owner.id === ownerId);
      if (approvedOwner) {
        setPendingOwners((owners) => owners.filter((owner) => owner.id !== ownerId));
        setApprovedOwners((owners) => [...owners, approvedOwner]);
      }
      setNotice("Owner registration approved. They can now sign in.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function generateOwnerRecoveryId(owner) {
    setLoading(true);
    setError("");
    setNotice("");
    setGeneratedRecoveryId(null);
    try {
      const result = await request(
        `/api/admin/owners/${owner.id}/password-recovery-id`,
        adminCredentials,
        { method: "POST" },
        "Admin authentication failed. Please sign in again."
      );
      setGeneratedRecoveryId({ ownerName: owner.ownerName || owner.pgName, recoveryId: result.recoveryId });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function removeOwner(owner) {
    const confirmed = window.confirm(
      `Permanently delete ${owner.pgName} (${owner.username}) and all associated residents, rent payments, rooms, and documents? This cannot be undone.`
    );
    if (!confirmed) return;

    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(
        `/api/admin/owners/${owner.id}`,
        adminCredentials,
        { method: "DELETE" },
        "Admin authentication failed. Please sign in again."
      );
      setPendingOwners((owners) => owners.filter((item) => item.id !== owner.id));
      setApprovedOwners((owners) => owners.filter((item) => item.id !== owner.id));
      setNotice(`${owner.pgName} and all associated data were permanently deleted.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function logout() {
    setProfileOpen(false);
    setProfileEditing(false);
    sessionStorage.removeItem("haven-auth-session");
    setCredentials(null);
    setResidentPage({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
      first: true,
      last: true
    });
    setResidentPageIndex(0);
    setDashboardSummary(null);
    setRooms([]);
    setRoomForm({ roomNumber: "", sharing: "" });
    setMonthlyPaymentReport(null);
    setDashboardView("OVERVIEW");
    setLoginForm({ username: "", password: "" });
    setRecoveryForm({ recoveryId: "", newPassword: "", confirmPassword: "" });
    setProfileForm({
      username: "",
      pgName: "",
      location: "",
      mobileNumber: "",
      ownerName: "",
      propertyType: "",
      locality: "",
      city: ""
    });
    setSearchText("");
    setSelectedStatus("ACTIVE");
    setForm(emptyForm);
    setEditingId(null);
    setFormOpen(false);
    setError("");
    setNotice("");
    setAuthMode("LANDING");
    setDocumentResident(null);
    setDocumentPreview(null);
  }

  function handleSearch(event) {
    event.preventDefault();
    setResidentPageIndex(0);
  }

  async function addRoom(event) {
    event.preventDefault();
    if (!roomForm.sharing) {
      setError("Choose a sharing capacity.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const room = await request(`${RESIDENTS_API}/rooms`, credentials, {
        method: "POST",
        body: JSON.stringify({ ...roomForm, sharing: Number(roomForm.sharing) })
      });
      await loadDashboard(credentials);
      setRoomForm({ roomNumber: "", sharing: "" });
      setNotice(`Room ${room.roomNumber} added.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteRoom(roomNumber) {
    if (!window.confirm(`Delete room ${roomNumber}? This cannot be undone.`)) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(`${RESIDENTS_API}/rooms/${encodeURIComponent(roomNumber)}`, credentials, { method: "DELETE" });
      await loadDashboard(credentials);
      setNotice(`Room ${roomNumber} deleted.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function changePaymentPeriod(event) {
    setSelectedPaymentPeriod(event.target.value);
  }

  function shiftPaymentPeriod(offset) {
    const [year, month] = selectedPaymentPeriod.split("-").map(Number);
    const shifted = new Date(year, month - 1 + offset, 1);
    const period = `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
    const firstPaymentPeriod = dashboardSummary?.firstPaymentPeriod || "";
    if ((!firstPaymentPeriod || period >= firstPaymentPeriod) && period <= currentPaymentPeriod) {
      setSelectedPaymentPeriod(period);
    }
  }

  function showResidentsByStatus(status) {
    navigateDashboard("TENANTS");
    setRentPaymentResident(null);
    setPaymentDraft(null);
    setSelectedStatus(status);
    setSearchText("");
    setResidentPageIndex(0);
    setError("");
    setNotice("");
  }

  function showMonthlyPayments() {
    navigateDashboard("PAYMENTS");
    setRentPaymentResident(null);
    setPaymentDraft(null);
    setSearchText("");
    setError("");
    setNotice("");
  }

  function startCreate() {
    navigateDashboard("TENANTS");
    setRentPaymentResident(null);
    setPaymentDraft(null);
    setEditingId(null);
    setForm(emptyForm);
    setPhotoFile(null);
    setIdentityProofFile(null);
    setDocumentPreview(null);
    setError("");
    setNotice("");
    setFormOpen(true);
  }

  function startEdit(resident) {
    setEditingId(resident.id);
    setForm(residentToForm(resident));
    setPhotoFile(null);
    setIdentityProofFile(null);
    setDocumentPreview(null);
    setError("");
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setForm(emptyForm);
    setEditingId(null);
    setPhotoFile(null);
    setIdentityProofFile(null);
    setDocumentPreview(null);
    setDocumentError("");
    setError("");
  }

  function navigateDashboard(view, replaceHistory = false, historyData = {}) {
    if (view !== dashboardView || replaceHistory) {
      const updateHistory = replaceHistory ? "replaceState" : "pushState";
      window.history[updateHistory](
        { havenDashboard: true, dashboardView: view, ...historyData },
        "",
        window.location.href
      );
    }
    setDashboardView(view);
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!form.sharing || ![1, 2, 3, 4].includes(Number(form.sharing))) {
      setError("Choose a sharing option.");
      return;
    }
    for (const [file, description, allowedTypes] of [
      [photoFile, "Resident photo", ["image/jpeg", "image/png"]],
      [identityProofFile, "Identity proof", ["image/jpeg", "image/png", "application/pdf"]]
    ]) {
      if (!file) continue;
      if (!allowedTypes.includes(file.type)) {
        setError(`${description} must be ${allowedTypes.length === 2 ? "a JPEG or PNG image" : "a JPEG, PNG, or PDF file"}.`);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`${description} must be 5 MB or smaller.`);
        return;
      }
    }
    setLoading(true);
    setError("");
    setNotice("");
    const payload = {
      ...form,
      sharing: Number(form.sharing),
      rent: Number(form.rent),
      advanceAmount: Number(form.advanceAmount)
    };
    let residentId = editingId;
    const creatingResident = editingId === null;
    const uploadingFiles = Boolean(photoFile || identityProofFile);
    let residentDetailsSaved = false;
    let failedStep = "saving resident details";
    try {
      if (residentId === null) {
        const createdResident = await request(`${RESIDENTS_API}/post`, credentials, {
          method: "POST",
          body: JSON.stringify(payload)
        });
        residentId = createdResident.id;
        setEditingId(residentId);
      } else {
        await request(`${RESIDENTS_API}/${residentId}`, credentials, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
      }
      residentDetailsSaved = true;

      for (const [type, file] of [["photo", photoFile], ["identity-proof", identityProofFile]]) {
        if (!file) continue;
        failedStep = type === "photo" ? "uploading the resident photo" : "uploading the identity proof";
        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Choose files smaller than 5 MB.");
        }
        const body = new FormData();
        body.append("file", file);
        await request(`${RESIDENTS_API}/${residentId}/${type}`, credentials, {
          method: "POST",
          body
        });
        if (type === "photo") {
          setPhotoFile(null);
          if (photoInput.current) photoInput.current.value = "";
        } else {
          setIdentityProofFile(null);
          if (identityProofInput.current) identityProofInput.current.value = "";
        }
      }

      failedStep = "refreshing the resident list";
      await refreshOwnerData(credentials);
      setNotice(
        creatingResident
          ? uploadingFiles
            ? "Resident details and selected files submitted successfully."
            : "Resident details submitted successfully."
          : uploadingFiles
            ? "Resident details updated and selected files uploaded successfully."
            : "Resident details updated successfully."
      );
      setFormOpen(false);
      setForm(emptyForm);
      setEditingId(null);
      setPhotoFile(null);
      setIdentityProofFile(null);
      setDocumentPreview(null);
    } catch (requestError) {
      if (residentDetailsSaved) {
        let refreshError = null;
        try {
          await refreshOwnerData(credentials);
        } catch (followUpError) {
          refreshError = followUpError;
        }
        const message = failedStep === "refreshing the resident list"
          ? `Resident details and uploaded files were saved, but refreshing the resident list failed: ${requestError.message}`
          : `Resident details were saved, but ${failedStep} failed: ${requestError.message}`;
        setError(refreshError ? `${message} The resident list could not be refreshed: ${refreshError.message}` : message);
      } else {
        setError(requestError.message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function markVacated(resident) {
    if (!window.confirm(`Mark ${resident.name} in room ${resident.roomNumber} as vacated? Their record will be retained.`)) {
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(`${RESIDENTS_API}/${resident.id}`, credentials, { method: "DELETE" });
      setResidentDetails(null);
      setNotice("Resident marked as vacated successfully. Their history has been preserved.");
      await refreshOwnerData(credentials);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function permanentlyDeleteResident(resident) {
    if (!window.confirm(`Permanently delete ${resident.name} in room ${resident.roomNumber}? This also removes their documents and cannot be undone.`)) {
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      await request(`${RESIDENTS_API}/${resident.id}/permanent`, credentials, { method: "DELETE" });
      setResidentDetails(null);
      setNotice("Resident and their documents permanently deleted.");
      await refreshOwnerData(credentials);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function openRentPayments(resident, year = null, month = null, fullPage = false) {
    const joiningYear = Number(resident.joiningDate.slice(0, 4));
    const requestedYear = year ?? Math.max(new Date().getFullYear(), joiningYear);
    setResidentDetails(null);
    if (fullPage) navigateDashboard("RECORD_PAYMENT", false, { paymentResident: resident });
    else navigateDashboard("PAYMENTS");
    setRentPaymentResident(null);
    setPaymentDraft(null);
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const payments = await request(
        `${RESIDENTS_API}/${resident.id}/rent-payments?year=${requestedYear}`,
        credentials);
      setRentPaymentResident(resident);
      setRentPaymentYear(requestedYear);
      setRentPayments(payments);
      if (month) {
        const selectedPayment = payments.find((payment) => payment.month === month);
        setPaymentDraft({
          month,
          amount: selectedPayment?.amount
            ? String(Math.max(0, Number(resident.rent) - Number(selectedPayment.amount)))
            : String(resident.rent),
          paidDate: selectedPayment?.paidDate || new Date().toISOString().slice(0, 10),
          method: selectedPayment?.method || "CASH"
        });
      } else {
        setPaymentDraft(null);
      }
    } catch (requestError) {
      if (fullPage) navigateDashboard("PAYMENTS", true);
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function saveRentPayment(event) {
    event.preventDefault();
    if (!rentPaymentResident || !paymentDraft) return;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const result = await request(
        `${RESIDENTS_API}/${rentPaymentResident.id}/rent-payments/${rentPaymentYear}/${paymentDraft.month}`,
        credentials,
        {
          method: "PUT",
          body: JSON.stringify({
            amount: Number(paymentDraft.amount),
            paidDate: paymentDraft.paidDate,
            method: paymentDraft.method
          })
        });
      setRentPayments((payments) => [
        ...payments.filter((payment) => payment.month !== result.month),
        result
      ].sort((first, second) => first.month - second.month));
      await refreshOwnerData(credentials);
      setPaymentDraft(null);
      setNotice(result.wasAlreadyPaid
        ? "Rent payment details updated."
        : "Rent payment saved successfully.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function viewDocument(resident, documentType) {
    setLoading(true);
    setError("");
    setDocumentError("");
    setDocumentPreview(null);
    if (!formOpen) setViewerResident(resident);
    const documentName = documentType === "photo" ? "Resident photo" : "Identity proof";
    try {
      const response = await fetch(
        apiUrl(`${RESIDENTS_API}/${resident.id}/${documentType === "photo" ? "photo" : "identity-proof"}`),
        { headers: { Authorization: `Basic ${encodeBasicCredentials(credentials)}` } }
      );
      if (!response.ok) {
        if (response.status === 401) throw new Error("Your sign-in is no longer valid. Sign out and sign in again.");
        if (response.status === 404) throw new Error("This resident does not have that file uploaded yet.");
        if (response.status === 410) throw new Error("The file was uploaded before but is no longer available on the server. Please edit the resident and upload it again.");
        let detail = "";
        try {
          const errorBody = await response.json();
          detail = errorBody.detail || errorBody.message || "";
        } catch {
          detail = "";
        }
        throw new Error(detail || `Could not open document (${response.status}).`);
      }
      const blob = await response.blob();
      const preview = { url: URL.createObjectURL(blob), contentType: blob.type, title: documentName };
      if (formOpen) {
        setDocumentPreview(preview);
      } else {
        setViewerResident(resident);
        setDocumentPreview(preview);
      }
    } catch (requestError) {
      setDocumentError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function updateForm(event) {
    const { name, value } = event.target;
    const nextValue = name === "mobileNumber" ? value.replace(/\D/g, "").slice(0, 10) : value;
    setForm((current) => ({ ...current, [name]: nextValue }));
  }

  if (authRestoring) {
    return <main className="session-loading" role="status" aria-label="Loading">
      <span className="loading-spinner" aria-hidden="true" />
    </main>;
  }

  if (!credentials) {
    if (adminCredentials) {
      return (
        <main className="admin-page-shell">
          <header className="admin-topbar">
            <a className="brand" href="/" aria-label="Haven home">
              <span className="brand-mark">H</span>
              <span>haven<span className="brand-period">.</span></span>
            </a>
            <button type="button" className="button button-light" onClick={() => {
              sessionStorage.removeItem("haven-auth-session");
              setAdminCredentials(null);
              setAdminLoginForm({ email: "", password: "" });
              setPendingOwners([]);
              setApprovedOwners([]);
              setGeneratedRecoveryId(null);
              setAuthMode("LANDING");
              setError("");
              setNotice("");
            }}>Admin sign out</button>
          </header>
          <section className="admin-page-content">
            <div className="admin-page-heading">
              <div>
                <p className="eyebrow">ADMIN PORTAL</p>
                <h1>Owner management</h1>
                <p className="muted">Review registrations and manage owner access across Haven.</p>
              </div>
              <button type="button" className="button button-light" disabled={loading} onClick={handleAdminRefresh}>{loading ? "Refreshing..." : "Refresh owners"}</button>
            </div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {notice && <div className="alert alert-success alert-centered" role="status">{notice}</div>}
            {generatedRecoveryId && <div className="admin-recovery-id" role="status">
              <div><strong>Recovery ID for {generatedRecoveryId.ownerName}</strong><span>Give this ID directly to the owner. It expires in 24 hours and works once.</span></div>
              <code>{generatedRecoveryId.recoveryId.match(/.{1,4}/g).join("-")}</code>
              <button type="button" className="button button-light" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(generatedRecoveryId.recoveryId.match(/.{1,4}/g).join("-"));
                  setNotice("Recovery ID copied. Share it directly with the owner.");
                } catch {
                  setNotice("Select and copy the recovery ID above, then share it directly with the owner.");
                }
              }}>Copy ID</button>
            </div>}
            <div className="admin-total-card">
              <span>Total registered owners</span>
              <strong>{pendingOwners.length + approvedOwners.length}</strong>
              <small>{pendingOwners.length} waiting · {approvedOwners.length} approved</small>
            </div>
            <div className="admin-owner-columns">
              {[
                { title: "Waiting approval", owners: pendingOwners, status: "PENDING", empty: "No registrations are waiting for approval." },
                { title: "Approved owners", owners: approvedOwners, status: "APPROVED", empty: "No approved owners yet." }
              ].map(({ title, owners, status, empty }) => (
                <section className="admin-owner-column" key={status} aria-label={`${title}: ${owners.length}`}>
                  <header className="admin-owner-column-heading">
                    <h2>{title}</h2>
                    <span>{owners.length}</span>
                  </header>
                  {owners.length === 0 ? (
                    <div className="admin-empty-state"><p>{empty}</p></div>
                  ) : (
                    <div className="admin-owner-list">
                      {owners.map((owner, index) => (
                        <article className="admin-owner-card" key={owner.id}>
                          <div className="admin-owner-number">Owner No. {index + 1}</div>
                          <div className="admin-owner-card-main">
                                          <div className="admin-owner-avatar" aria-hidden="true">{(owner.ownerName || owner.pgName || "O").trim().charAt(0).toUpperCase()}</div>
                            <div className="admin-owner-info">
                              <div className="admin-owner-title">
                                <strong>{owner.pgName}</strong>
                                <span className={`owner-status ${status === "PENDING" ? "owner-status-pending" : "owner-status-approved"}`}>{status === "PENDING" ? "Pending" : "Approved"}</span>
                              </div>
                              <div className="admin-owner-details">
                                              {owner.ownerName && <span><small>USERNAME</small>{owner.ownerName}</span>}
                                              <span><small>EMAIL</small>{owner.username}</span>
                                              <span><small>MOBILE NUMBER</small>{owner.mobileNumber || "Not provided"}</span>
                                              {owner.propertyType && <span><small>OCCUPANCY</small>{owner.propertyType === "CO_LIVING" ? "Co-living" : owner.propertyType === "BOYS" ? "Boys" : "Girls"}</span>}
                                              <span><small>LOCALITY · CITY</small>{[owner.locality, owner.city].filter(Boolean).join(", ") || owner.location || "Not provided"}</span>
                              </div>
                            </div>
                          </div>
                          <div className="admin-owner-actions">
                            {status === "PENDING" && <button type="button" className="button button-primary" disabled={loading} onClick={() => approveOwner(owner.id)}>Approve owner</button>}
                            {status === "APPROVED" && <button type="button" className="button button-light" disabled={loading} onClick={() => generateOwnerRecoveryId(owner)}>Generate recovery ID</button>}
                            <button type="button" className="button button-danger" disabled={loading} onClick={() => removeOwner(owner)}>Remove owner</button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          </section>
        </main>
      );
    }

    if (authMode === "LANDING") {
      return (
        <main className="public-landing">
          <header className="landing-header">
            <a className="brand" href="/" aria-label="Haven home">
              <span className="brand-mark">H</span>
              <span>haven<span className="brand-period">.</span></span>
            </a>
          </header>
          <section className="landing-hero">
            <div className="landing-copy">
              <p className="eyebrow">PG MANAGEMENT, MADE SIMPLE</p>
              <h1>Run your PG with <span>less paperwork.</span></h1>
              <p className="muted">Keep resident records, room availability, and month-by-month rent payments together in one clear, secure dashboard.</p>
              <div className="landing-hero-actions">
                <button type="button" className="button button-primary" onClick={() => setAuthMode("SETUP")}>Set up your property</button>
                <button type="button" className="button button-light" onClick={() => setAuthMode("LOGIN")}>Owner portal</button>
                <button type="button" className="button button-light" onClick={() => setAuthMode("ADMIN_LOGIN")}>Admin portal</button>
              </div>
              <p className="landing-approval-note">New owner accounts require administrator approval.</p>
            </div>
            <div className="landing-preview" aria-label="Dashboard features preview">
              <div className="landing-preview-top"><span /><span /><span /><strong>Owner dashboard</strong></div>
              <div className="landing-preview-stat"><span>Active residents</span><strong>All in one place</strong></div>
              <div className="landing-preview-row"><span className="landing-preview-icon">⌂</span><div><strong>Rooms & beds</strong><small>See available beds at a glance</small></div><b>→</b></div>
              <div className="landing-preview-row"><span className="landing-preview-icon landing-preview-rent">₹</span><div><strong>Monthly rent</strong><small>Track paid and pending months</small></div><b>→</b></div>
              <div className="landing-preview-row"><span className="landing-preview-icon landing-preview-docs">✓</span><div><strong>Resident records</strong><small>Store key details and documents</small></div><b>→</b></div>
            </div>
          </section>
          <section className="landing-insights" aria-labelledby="landing-insights-title">
            <div className="landing-insights-heading">
              <p className="eyebrow">A QUICK LOOK INSIDE</p>
              <h2 id="landing-insights-title">Know your property at a glance</h2>
              <p>Simple occupancy and rent views help you spot what needs attention.</p>
            </div>
            <div className="landing-insight-grid">
              <article className="landing-chart-card">
                <div className="landing-chart-heading"><div><span>OCCUPANCY MIX</span><strong>Residents by property type</strong></div><span className="landing-chart-icon">⌂</span></div>
                <div className="occupancy-mix-bar" role="img" aria-label="Illustrative chart showing co-living, boys and girls occupancy categories">
                  <span className="mix-coliving" /><span className="mix-boys" /><span className="mix-girls" />
                </div>
                <div className="occupancy-mix-legend">
                  <span><i className="mix-coliving" />Co-living</span>
                  <span><i className="mix-boys" />Boys</span>
                  <span><i className="mix-girls" />Girls</span>
                </div>
              </article>
              <article className="landing-chart-card">
                <div className="landing-chart-heading"><div><span>RENT COLLECTION</span><strong>Monthly payment tracking</strong></div><span className="landing-chart-icon">₹</span></div>
                <div className="rent-bars" role="img" aria-label="Illustrative monthly rent collection chart">
                  {[48, 68, 56, 82, 64, 92, 73].map((height, index) => <span key={index} style={{ "--bar-height": `${height}%` }} />)}
                </div>
                <div className="rent-bars-labels"><span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span><span>Jul</span></div>
              </article>
            </div>
            <p className="landing-insights-note">Illustrative dashboard preview · live totals are shown after you sign in.</p>
          </section>
          <section className="landing-features" aria-labelledby="landing-features-title">
            <p className="eyebrow">MADE FOR EVERYDAY PG WORK</p>
            <h2 id="landing-features-title">The essentials, all together</h2>
            <div className="landing-feature-grid">
              <article><img src="https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=720&q=80" alt="Team working together" loading="lazy" /><span>01</span><h3>Resident management</h3><p>Keep resident details, joining status, and important documents organised.</p></article>
              <article><img src="https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=720&q=80" alt="Bright shared living space" loading="lazy" /><span>02</span><h3>Rooms and bed availability</h3><p>Set room sharing and see how many beds are available before assigning residents.</p></article>
              <article><img src="https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=720&q=80" alt="Organised payment records" loading="lazy" /><span>03</span><h3>Monthly rent tracking</h3><p>Check outstanding rent by month and record payments for each month separately.</p></article>
            </div>
          </section>
          <footer className="landing-footer">Haven · A clearer way to manage your PG</footer>
        </main>
      );
    }

    return (
      <main className={`login-shell pgcaptain-auth-shell${authMode === "SETUP" ? " registration-auth-shell" : ""}`}>
        <aside className="auth-showcase">
          <a className="brand" href="/" aria-label="Haven home" onClick={(event) => {
            event.preventDefault();
            window.history.back();
            setError("");
            setNotice("");
          }}>
            <span className="brand-mark">H</span>
            <span>haven<span className="brand-period">.</span></span>
          </a>
          <div className="auth-showcase-copy">
            <p className="eyebrow">A BETTER WAY TO RUN YOUR PG</p>
            <h2>More time for people.<br /><span>Less time on paperwork.</span></h2>
            <p>Keep residents, rooms and rent in one calm, clear workspace.</p>
            <div className="auth-showcase-points" aria-label="Haven features">
              <span><b>✓</b> Resident records in one place</span>
              <span><b>✓</b> Room occupancy at a glance</span>
              <span><b>✓</b> Rent tracking made simple</span>
            </div>
          </div>
          <div className="auth-showcase-decoration" aria-hidden="true">
            <span className="showcase-orbit showcase-orbit-one" />
            <span className="showcase-orbit showcase-orbit-two" />
            <span className="showcase-spark">✦</span>
          </div>
          <p className="auth-showcase-footer">Thoughtfully designed for everyday PG management.</p>
        </aside>
        <section className="login-card pgcaptain-auth-card">
          <a className="brand" href="/" aria-label="Haven home" onClick={(event) => {
            event.preventDefault();
            window.history.back();
            setError("");
            setNotice("");
          }}>
            <span className="brand-mark">H</span>
            <span>haven<span className="brand-period">.</span></span>
          </a>
          <div className="pgcaptain-auth-intro">
            <p className="eyebrow">{authMode.startsWith("ADMIN_") ? "ADMIN PORTAL" : authMode === "SETUP" ? "CREATE ACCOUNT" : authMode === "FORGOT_PASSWORD" ? "ACCOUNT RECOVERY" : authMode === "REGISTRATION_SUCCESS" ? "REGISTRATION STATUS" : "OWNER PORTAL"}</p>
            <h1>{authMode === "REGISTRATION_SUCCESS" ? "Awaiting approval" : authMode === "SETUP" ? "Create your account" : authMode === "ADMIN_LOGIN" ? "Admin sign in" : authMode === "FORGOT_PASSWORD" || authMode === "ADMIN_FORGOT_PASSWORD" ? "Reset your password" : "Sign in to Haven"}</h1>
            {authMode === "LOGIN" && <p className="muted">Owners, managers and front-desk staff.</p>}
            {authMode === "SETUP" && <p className="muted">Add your details and property information to request owner access.</p>}
            {authMode === "FORGOT_PASSWORD" && <p className="muted">Ask the administrator for a recovery ID, then enter it below with your new password.</p>}
            {authMode === "ADMIN_FORGOT_PASSWORD" && <p className="muted">Generate a one-time ID, retrieve it from protected backend logs, and use it to set a new password.</p>}
          </div>
          {authMode === "REGISTRATION_SUCCESS" && <div className="approval-wait-card" role="status">
            <span className="approval-wait-icon">✓</span>
            <strong>Submission received</strong>
            <p>Your owner registration for <b>{registrationSuccessPgName}</b> is waiting for administrator approval.</p>
            <small>This page will take you to sign in as soon as your account is approved.</small>
          </div>}
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          {notice && <div className="alert alert-success alert-centered" role="status">{notice}</div>}
          {authMode === "LOGIN" && <>
            <div className="pgcaptain-form-surface">
              <form className="stack-form" onSubmit={handleLogin}>
                <label>Email<input type="email" autoComplete="email" placeholder="you@yourpg.in" required value={loginForm.username} onChange={(event) => setLoginForm({ ...loginForm, username: event.target.value })} /></label>
                <label>Password<SecretInput autoComplete="current-password" placeholder="Your password" required value={loginForm.password} onChange={(event) => setLoginForm({ ...loginForm, password: event.target.value })} /></label>
                <button className="button button-primary button-wide" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
              </form>
            </div>
            <p className="auth-forgot-link"><button type="button" onClick={() => {
              setRecoveryForm({ recoveryId: "", newPassword: "", confirmPassword: "" });
              setError("");
              setNotice("");
              setAuthMode("FORGOT_PASSWORD");
            }}>Forgot password?</button></p>
            <p className="auth-register-link">New here? <button type="button" onClick={() => setAuthMode("SETUP")}>Register your property</button></p>
          </>}
          {authMode === "FORGOT_PASSWORD" && <div className="pgcaptain-form-surface">
            <form className="stack-form" onSubmit={handlePasswordReset}>
              <label>Recovery ID<input autoComplete="one-time-code" maxLength="19" placeholder="XXXX-XXXX-XXXX-XXXX" required value={recoveryForm.recoveryId} onChange={(event) => setRecoveryForm({ ...recoveryForm, recoveryId: event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 16) })} /></label>
              <label>New password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" required value={recoveryForm.newPassword} onChange={(event) => setRecoveryForm({ ...recoveryForm, newPassword: event.target.value })} /></label>
              <label>Confirm new password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" required value={recoveryForm.confirmPassword} onChange={(event) => setRecoveryForm({ ...recoveryForm, confirmPassword: event.target.value })} /></label>
              <button className="button button-primary button-wide" disabled={loading}>{loading ? "Changing password…" : "Change password"}</button>
            </form>
          </div>}
          {authMode === "ADMIN_FORGOT_PASSWORD" && <div className="pgcaptain-form-surface">
            <form className="stack-form" onSubmit={handleAdminRecoveryRequest}>
              <label>Admin email<input type="email" autoComplete="email" required value={adminRecoveryForm.email} onChange={(event) => setAdminRecoveryForm({ ...adminRecoveryForm, email: event.target.value })} /></label>
              <button className="button button-light button-wide" disabled={loading}>{loading ? "Generating recovery ID…" : "Generate recovery ID"}</button>
            </form>
            <form className="stack-form admin-reset-form" onSubmit={handleAdminPasswordReset}>
              <label>Recovery ID<input autoComplete="one-time-code" maxLength="19" placeholder="XXXX-XXXX-XXXX-XXXX" required value={adminRecoveryForm.recoveryId} onChange={(event) => setAdminRecoveryForm({ ...adminRecoveryForm, recoveryId: event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 16) })} /></label>
              <label>New password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" required value={adminRecoveryForm.newPassword} onChange={(event) => setAdminRecoveryForm({ ...adminRecoveryForm, newPassword: event.target.value })} /></label>
              <label>Confirm new password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" required value={adminRecoveryForm.confirmPassword} onChange={(event) => setAdminRecoveryForm({ ...adminRecoveryForm, confirmPassword: event.target.value })} /></label>
              <button className="button button-primary button-wide" disabled={loading}>{loading ? "Changing password…" : "Change admin password"}</button>
            </form>
          </div>}
          {authMode === "ADMIN_LOGIN" && <div className="pgcaptain-form-surface">
            <form className="stack-form" onSubmit={handleAdminLogin}>
              <label>Admin email<input type="email" autoComplete="username" required value={adminLoginForm.email} onChange={(event) => setAdminLoginForm({ ...adminLoginForm, email: event.target.value })} /></label>
              <label>Password<SecretInput autoComplete="current-password" required value={adminLoginForm.password} onChange={(event) => setAdminLoginForm({ ...adminLoginForm, password: event.target.value })} /></label>
              <button className="button button-primary button-wide" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
            </form>
            <p className="auth-forgot-link"><button type="button" onClick={() => {
              setAdminRecoveryForm({ email: adminLoginForm.email, recoveryId: "", newPassword: "", confirmPassword: "" });
              setError("");
              setNotice("");
              setAuthMode("ADMIN_FORGOT_PASSWORD");
            }}>Forgot password?</button></p>
          </div>}
          {authMode === "SETUP" && <form className="stack-form pgcaptain-form-surface auth-registration-form" onSubmit={handleSetupOwner}>
            <div className="auth-registration-grid">
              <label>Username<input autoComplete="name" maxLength="100" placeholder="Your name" required value={setupForm.ownerName} onChange={(event) => setSetupForm({ ...setupForm, ownerName: event.target.value })} /></label>
              <label>Mobile number<span className="mobile-input"><b>+91</b><input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" maxLength="10" pattern="[6-9][0-9]{9}" required value={setupForm.mobileNumber} onChange={(event) => setSetupForm({ ...setupForm, mobileNumber: event.target.value.replace(/\D/g, "").slice(0, 10) })} /></span></label>
              <label>Email<input type="email" autoComplete="email" placeholder="you@example.com" maxLength="100" required value={setupForm.email} onChange={(event) => setSetupForm({ ...setupForm, email: event.target.value })} /></label>
              <label>Property name<input autoComplete="organization" maxLength="100" placeholder="Your PG or co-living name" required value={setupForm.pgName} onChange={(event) => setSetupForm({ ...setupForm, pgName: event.target.value })} /></label>
              <fieldset className="occupancy-field">
                <legend>Occupancy</legend>
                <div className="occupancy-segmented" role="group" aria-label="Occupancy type">
                  {[["CO_LIVING", "Co-living"], ["BOYS", "Boys"], ["GIRLS", "Girls"]].map(([value, label]) => (
                    <button
                      type="button"
                      className={setupForm.propertyType === value ? "selected" : ""}
                      aria-pressed={setupForm.propertyType === value}
                      key={value}
                      onClick={() => setSetupForm({ ...setupForm, propertyType: value })}
                    >{label}</button>
                  ))}
                </div>
                      <input type="hidden" value={setupForm.propertyType} />
              </fieldset>
              <label>Locality<input autoComplete="address-level3" maxLength="100" placeholder="Area or neighbourhood" required value={setupForm.locality} onChange={(event) => setSetupForm({ ...setupForm, locality: event.target.value })} /></label>
              <label>City<input autoComplete="address-level2" maxLength="100" placeholder="City" required value={setupForm.city} onChange={(event) => setSetupForm({ ...setupForm, city: event.target.value })} /></label>
              <label className="password-field">Password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" aria-describedby="registration-password-help" required value={setupForm.password} onChange={(event) => setSetupForm({ ...setupForm, password: event.target.value })} />
                <span id="registration-password-help" className={`field-help${setupForm.password.length > 0 && setupForm.password.length < 12 ? " field-help-error" : ""}`} aria-live="polite">
                  {setupForm.password.length >= 12
                    ? "Password length meets the 12-character minimum."
                    : setupForm.password.length > 0
                      ? `Use at least 12 characters (${setupForm.password.length}/12).`
                      : "Use at least 12 characters."}
                </span>
              </label>
              <label className="password-field">Retype password<SecretInput minLength={12} maxLength="128" autoComplete="new-password" required value={setupForm.confirmPassword} onChange={(event) => setSetupForm({ ...setupForm, confirmPassword: event.target.value })} />
                {setupForm.confirmPassword && setupForm.password !== setupForm.confirmPassword && <span className="field-help field-help-error" role="status">Passwords do not match.</span>}
              </label>
            </div>
            <button className="button button-primary button-wide" disabled={loading}>{loading ? "Submitting…" : "Submit"}</button>
            <p className="auth-registration-note">Your account will be ready to sign in after administrator approval.</p>
          </form>}
          <button type="button" className="text-action auth-back-button" onClick={() => { window.history.back(); setError(""); setNotice(""); }}>← Back</button>
        </section>
      </main>
    );
  }

  const editingResident = residents.find((resident) => resident.id === editingId) || null;
  const roomAvailability = rooms
    .filter((room) => room.roomNumber.toLocaleLowerCase().includes(roomSearchText.trim().toLocaleLowerCase()))
    .sort((first, second) => first.roomNumber.localeCompare(second.roomNumber, undefined, { numeric: true }));
  const totalEmptyBeds = dashboardSummary?.availableBeds ?? 0;
  const firstPaymentPeriod = dashboardSummary?.firstPaymentPeriod || "";
  const pendingPayments = monthlyPaymentReport?.residents.filter((payment) => payment.remaining > 0) || [];
  const pendingPaymentSearch = pendingPaymentSearchText.trim().toLocaleLowerCase();
  const visiblePendingPayments = pendingPayments.filter((payment) =>
    !pendingPaymentSearch
    || String(payment.residentName || "").toLocaleLowerCase().includes(pendingPaymentSearch)
    || String(payment.roomNumber || "").toLocaleLowerCase().includes(pendingPaymentSearch)
  );
  const monthlyMemberCount = monthlyPaymentReport?.residents.length || 0;
  const monthlyEmptyBeds = dashboardSummary
    ? Math.max(0, dashboardSummary.totalBeds - monthlyMemberCount)
    : null;
  const currentPaymentPeriod = getCurrentPaymentPeriod();
  const monthlyPaymentsOpen = dashboardView === "PAYMENTS";
  const emptyBedsOpen = dashboardView === "BEDS";
  const ownerWorkspaceOpen = dashboardView === "OVERVIEW";
  const occupiedBedPercent = dashboardSummary?.totalBeds
    ? Math.min(100, Math.round((dashboardSummary.occupiedBeds / dashboardSummary.totalBeds) * 100))
    : 0;
  const rentCollectionTotal = Number(dashboardSummary?.monthlyRentCollection || 0)
    + Number(dashboardSummary?.pendingRentAmount || 0);
  const rentCollectionPercent = rentCollectionTotal > 0
    ? Math.min(100, Math.round((Number(dashboardSummary?.monthlyRentCollection || 0) / rentCollectionTotal) * 100))
    : 0;
  const residentForm = formOpen && (
    <div className={editingId === null ? "resident-form-inline" : "dialog-backdrop"}>
      <section
        className={`resident-dialog panel${editingId === null ? " resident-form-inline-card" : ""}`}
        role="dialog"
        aria-modal={editingId !== null}
        aria-labelledby="resident-form-title"
      >
        <div className="panel-heading resident-dialog-heading">
          <div>
            <p className="eyebrow">{editingId === null ? "NEW TENANT" : `EDITING TENANT #${editingId}`}</p>
            <h2 id="resident-form-title">{editingId === null ? "Add a tenant" : "Edit tenant details"}</h2>
            <p className="muted">Enter tenant details and attach their profile photo and identity proof.</p>
          </div>
          <button className="icon-button" onClick={closeForm} disabled={loading} aria-label="Close resident form">×</button>
        </div>
        {error && <div className="alert alert-error dialog-alert" role="alert">{error}</div>}
        <form className="resident-form" onSubmit={handleSave}>
          <div className="resident-fields">
            <div className="form-row">
              <label>Full name<input name="name" maxLength="100" required value={form.name} onChange={updateForm} /></label>
              <label>Father’s name<input name="fatherName" maxLength="100" required value={form.fatherName} onChange={updateForm} /></label>
            </div>
            <label>
              Mobile number
              <input type="tel" name="mobileNumber" inputMode="numeric" maxLength="10" pattern="[6-9][0-9]{9}" required value={form.mobileNumber} onChange={updateForm} />
            </label>
            <div className="form-row">
              <label>Room number<input name="roomNumber" maxLength="30" required value={form.roomNumber} onChange={updateForm} /></label>
              <SharingSelector
                value={form.sharing}
                onChange={(sharing) => setForm((current) => ({ ...current, sharing }))}
              />
            </div>
            <label>Joining date<input type="date" name="joiningDate" required value={form.joiningDate} onChange={updateForm} /></label>
            <div className="form-row">
              <label>Monthly rent (₹)<input type="number" name="rent" min="0.01" step="0.01" required value={form.rent} onChange={updateForm} /></label>
              <label>Advance (₹)<input type="number" name="advanceAmount" min="0" step="0.01" required value={form.advanceAmount} onChange={updateForm} /></label>
            </div>
            <label>Permanent address<textarea name="permanentAddress" rows="2" maxLength="1000" required value={form.permanentAddress} onChange={updateForm} /></label>
            <label>Company address<textarea name="companyAddress" rows="2" maxLength="1000" required value={form.companyAddress} onChange={updateForm} /></label>
          </div>

          <section className="attachments-section" aria-labelledby="attachments-heading">
            <div className="attachments-heading">
              <div>
                <p className="eyebrow">DOCUMENTS</p>
                <h3 id="attachments-heading">Photo & identity proof</h3>
              </div>
              <span className="private-chip"><span>◆</span> Private</span>
            </div>
            <p className="attachments-help">Add files now or when editing this resident. JPEG/PNG photos and JPEG/PNG/PDF proofs, up to 5 MB each.</p>
            <div className="attachment-grid">
              <div className="attachment-card">
                <span className="attachment-icon">▧</span>
                <span className="attachment-title">Resident photo</span>
                <span className="attachment-subtitle">{photoFile?.name || (editingResident?.hasPhoto ? "Photo already saved" : "No photo selected")}</span>
                <label className="file-picker">
                  <span>{photoFile ? "Choose a different photo" : "Choose photo"}</span>
                  <input ref={photoInput} type="file" accept="image/jpeg,image/png" onChange={(event) => setPhotoFile(event.target.files?.[0] || null)} />
                </label>
                {editingResident?.hasPhoto && editingId !== null && (
                  <button type="button" className="text-action attachment-view" onClick={() => viewDocument(editingResident, "photo")}>View saved photo</button>
                )}
              </div>
              <div className="attachment-card">
                <span className="attachment-icon proof-icon">▤</span>
                <span className="attachment-title">Identity proof</span>
                <span className="attachment-subtitle">{identityProofFile?.name || (editingResident?.hasIdentityProof ? "Proof already saved" : "No proof selected")}</span>
                <label className="file-picker">
                  <span>{identityProofFile ? "Choose a different file" : "Choose proof"}</span>
                  <input ref={identityProofInput} type="file" accept="image/jpeg,image/png,application/pdf" onChange={(event) => setIdentityProofFile(event.target.files?.[0] || null)} />
                </label>
                {editingResident?.hasIdentityProof && editingId !== null && (
                  <button type="button" className="text-action attachment-view" onClick={() => viewDocument(editingResident, "identity-proof")}>View saved proof</button>
                )}
              </div>
            </div>
            {documentError && <div className="alert alert-error document-message" role="alert">{documentError}</div>}
            {documentPreview && (
              <div className="document-preview">
                <div className="preview-title">{documentPreview.title}</div>
                {documentPreview.contentType.startsWith("image/") ? (
                  <img src={documentPreview.url} alt={documentPreview.title} />
                ) : (
                  <iframe title={documentPreview.title} src={documentPreview.url} />
                )}
              </div>
            )}
          </section>
          <div className="resident-form-footer">
            <p className="form-privacy"><span>◆</span> Only the signed-in owner can view saved files.</p>
            <div className="form-footer-actions">
              <button type="button" className="button button-light" onClick={closeForm} disabled={loading}>Cancel</button>
              <button type="submit" className="button button-primary" disabled={loading}>
                {loading ? "Saving resident…" : editingId === null ? "Save resident" : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
  return (
    <main className="dashboard owner-dashboard">
      <header className="topbar owner-topbar">
        <div className="brand" aria-label="Haven">
          <span className="brand-mark">H</span>
          <span>haven<span className="brand-period">.</span></span>
        </div>
        <div className="property-identity">
          <strong>{profileForm.pgName || "Your property"}</strong>
          <span>{[profileForm.locality, profileForm.city].filter(Boolean).join(", ") || profileForm.location || "Property location"}{profileForm.propertyType ? ` · ${profileForm.propertyType === "CO_LIVING" ? "Co-living" : profileForm.propertyType === "BOYS" ? "Boys" : "Girls"}` : ""}</span>
        </div>
        <div className="topbar-right">
          <button className="button button-primary topbar-payment-button" type="button" aria-label="Manage payments" title="Manage payments" aria-expanded={monthlyPaymentsOpen} onClick={showMonthlyPayments}>
            + Payment
          </button>
          <button className="owner-profile-button" type="button" onClick={openOwnerProfile} aria-label="Open owner profile">
            <OwnerAvatar profile={profileForm} credentials={credentials} version={profilePhotoVersion} />
            <span>{profileForm.ownerName || "Owner profile"}</span>
          </button>
        </div>
      </header>

      <div className="page-content">
        <nav className="dashboard-nav" aria-label="Property sections">
          <button type="button" className={dashboardView === "OVERVIEW" ? "active" : ""} aria-current={dashboardView === "OVERVIEW" ? "page" : undefined} onClick={() => {
            if (formOpen) closeForm();
            navigateDashboard("OVERVIEW");
          }}>Overview</button>
          <button
            type="button"
            className={`dashboard-nav-add-tenant${formOpen && editingId === null ? " active" : ""}`}
            aria-current={formOpen && editingId === null ? "page" : undefined}
            onClick={startCreate}
          >Add Tenant</button>
          {[
            ["TENANTS", "Tenants"],
            ["BEDS", "Beds"]
          ].map(([view, label]) => (
            <button type="button" className={dashboardView === view && !(view === "TENANTS" && formOpen && editingId === null) ? "active" : ""} aria-current={dashboardView === view && !(view === "TENANTS" && formOpen && editingId === null) ? "page" : undefined} key={view} onClick={() => {
              if (formOpen) closeForm();
              navigateDashboard(view);
              setRentPaymentResident(null);
              setPaymentDraft(null);
              if (view === "TENANTS") {
                setSelectedStatus("ACTIVE");
                setSearchText("");
                setResidentPageIndex(0);
              }
            }}>{label}</button>
          ))}
        </nav>
        {formOpen && editingId === null && residentForm}
        {(ownerWorkspaceOpen || (dashboardView === "TENANTS" && !(formOpen && editingId === null))) && <section className="page-heading">
          <div>
            <p className="eyebrow">YOUR PROPERTY</p>
            <h1>{ownerWorkspaceOpen ? "Overview" : "Tenants"}</h1>
            <p className="muted">{ownerWorkspaceOpen ? "A clear view of your residents, rooms and rent." : "Manage resident profiles, rooms and rent details."}</p>
          </div>
        </section>}

        {error && <div className="alert alert-error" role="alert">{error}</div>}
        {notice && <div className="alert alert-success alert-centered" role="status">{notice}</div>}

        {dashboardView === "RECORD_PAYMENT" && loading && !rentPaymentResident && (
          <div className="dashboard-loading-note" role="status">Loading rent history…</div>
        )}
        {ownerWorkspaceOpen && dashboardLoading && !dashboardSummary && (
          <div className="dashboard-loading-note" role="status">Loading your latest dashboard totals…</div>
        )}
        {ownerWorkspaceOpen && dashboardSummary && <section className="stats-grid" aria-label="Property overview">
          <button className={`stat-card stat-card-button${selectedStatus === "ACTIVE" ? " stat-card-selected" : ""}`} type="button" aria-pressed={selectedStatus === "ACTIVE"} onClick={() => showResidentsByStatus("ACTIVE")} disabled={loading}>
            <span className="stat-icon icon-active">✓</span>
            <div><p className="stat-label">Active residents</p><strong>{dashboardSummary.activeResidents}</strong></div>
          </button>
          <button className={`stat-card stat-card-button${selectedStatus === "VACATED" ? " stat-card-selected" : ""}`} type="button" aria-pressed={selectedStatus === "VACATED"} onClick={() => showResidentsByStatus("VACATED")} disabled={loading}>
            <span className="stat-icon icon-vacated">↗</span>
            <div><p className="stat-label">Vacated residents</p><strong>{dashboardSummary.vacatedResidents}</strong></div>
          </button>
          <button type="button" className="stat-card stat-card-button" onClick={() => navigateDashboard("BEDS")}>
            <span className="stat-icon icon-total">▦</span>
            <div><p className="stat-label">Total rooms</p><strong>{dashboardSummary.totalRooms}</strong></div>
          </button>
          <button type="button" className="stat-card stat-card-button" onClick={() => navigateDashboard("BEDS")}>
            <span className="stat-icon icon-total">▤</span>
            <div><p className="stat-label">Total beds</p><strong>{dashboardSummary.totalBeds}</strong></div>
          </button>
          <article className="stat-card stat-card-static">
            <span className="stat-icon icon-active">●</span>
            <div><p className="stat-label">Occupied beds</p><strong>{dashboardSummary.occupiedBeds}</strong></div>
          </article>
          <article className="stat-card stat-card-static">
            <span className="stat-icon icon-active">＋</span>
            <div><p className="stat-label">Available beds</p><strong>{dashboardSummary.availableBeds}</strong></div>
          </article>
          <article className="stat-card stat-card-static">
            <span className="stat-icon icon-pending">₹</span>
            <div><p className="stat-label">Pending rent for {currentMonthName}</p><strong>{formatCurrency(dashboardSummary.pendingRentAmount)}</strong></div>
          </article>
          <article className="stat-card stat-card-static">
            <span className="stat-icon icon-active">₹</span>
            <div><p className="stat-label">Collection for {currentMonthName}</p><strong>{formatCurrency(dashboardSummary.monthlyRentCollection)}</strong></div>
          </article>
        </section>}
        {ownerWorkspaceOpen && dashboardSummary && <section className="dashboard-insights-grid" aria-label="Property insights">
          <article className="dashboard-insight-card">
            <div className="dashboard-insight-heading">
              <div><p className="eyebrow">CAPACITY</p><h2>Bed occupancy</h2></div>
              <strong>{occupiedBedPercent}%</strong>
            </div>
            <div className="dashboard-progress" role="progressbar" aria-label="Bed occupancy" aria-valuemin="0" aria-valuemax="100" aria-valuenow={occupiedBedPercent}>
              <span className="dashboard-progress-occupancy" style={{ width: `${occupiedBedPercent}%` }} />
            </div>
            <p><strong>{dashboardSummary.occupiedBeds}</strong> occupied of <strong>{dashboardSummary.totalBeds}</strong> total beds</p>
          </article>
          <article className="dashboard-insight-card">
            <div className="dashboard-insight-heading">
              <div><p className="eyebrow">RENT OVERVIEW</p><h2>{currentMonthName} collection</h2></div>
              <strong>{rentCollectionPercent}%</strong>
            </div>
            <div className="dashboard-progress" role="progressbar" aria-label={`${currentMonthName} rent collected`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={rentCollectionPercent}>
              <span className="dashboard-progress-collection" style={{ width: `${rentCollectionPercent}%` }} />
            </div>
            <p><strong>{formatCurrency(dashboardSummary.monthlyRentCollection)}</strong> collected · <strong>{formatCurrency(dashboardSummary.pendingRentAmount)}</strong> pending</p>
          </article>
        </section>}

        {emptyBedsOpen && <section className="room-availability panel" id="room-availability" aria-labelledby="room-availability-title">
          <div className="room-availability-heading">
            <div>
              <p className="eyebrow">ROOMS</p>
              <h2 id="room-availability-title">Beds & availability</h2>
            </div>
          </div>
          <div className="total-beds-summary">
            <span>Total empty beds</span>
            <strong>{totalEmptyBeds}</strong>
          </div>
          <div className="room-availability-filters">
            <form className="room-add-form" onSubmit={addRoom}>
              <label>
                Room number
                <input
                  maxLength="30"
                  required
                  value={roomForm.roomNumber}
                  onChange={(event) => setRoomForm({ ...roomForm, roomNumber: event.target.value })}
                  placeholder="e.g. 101"
                />
              </label>
              <SharingSelector
                label="Sharing capacity"
                value={roomForm.sharing}
                onChange={(sharing) => setRoomForm({ ...roomForm, sharing })}
              />
              <button className="button button-primary" type="submit" disabled={loading}>{loading ? "Adding…" : "Add room"}</button>
            </form>
            <label className="room-search">
              Search rooms
              <input value={roomSearchText} onChange={(event) => setRoomSearchText(event.target.value)} placeholder="e.g. 101" />
            </label>
          </div>
          {roomAvailability.length === 0 ? (
            <p className="room-availability-empty">
              {roomSearchText.trim()
                ? "No rooms match this search."
                : "No rooms added yet. Add rooms with their sharing capacity to track vacancies."}
            </p>
          ) : (
            <div className="room-availability-grid">
              {roomAvailability.map((room) => (
                <article className={`room-availability-card${room.availableBeds > 0 ? " room-has-vacancy" : ""}`} key={room.roomNumber.toLocaleLowerCase()}>
                  <div className="room-card-heading">
                      <strong>Room {room.roomNumber}{room.sharing ? ` (${sharingLabel(room.sharing)})` : ""}</strong>
                      {room.configured && (
                      <button
                        type="button"
                        className="room-delete-button"
                        disabled={loading || room.residentCount > 0}
                        title={room.residentCount > 0 ? "This room has resident records and cannot be deleted." : `Delete room ${room.roomNumber}`}
                        onClick={() => deleteRoom(room.roomNumber)}
                      >Delete room</button>
                    )}
                  </div>
                  <p>{room.occupied} occupied · {room.sharing ? `${room.availableBeds} available` : "capacity not configured"}</p>
                </article>
              ))}
            </div>
          )}
        </section>}

        {dashboardView !== "BEDS" && <>
        {monthlyPaymentsOpen ? (
          <section className="panel monthly-payments-panel" id="monthly-payments" aria-labelledby="monthly-payments-title">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">MONTHLY RENT</p>
                <h2 id="monthly-payments-title">
                  Manage payments
                  {monthlyPaymentReport && <span className="count-pill">{new Date(monthlyPaymentReport.year, monthlyPaymentReport.month - 1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>}
                </h2>
                <p className="muted">Review rent month by month. Record each month separately, even when collecting multiple months together.</p>
              </div>
              <div className="payment-period-selector">
                <span>Payment month</span>
                <div className="payment-period-controls">
                  <button type="button" className="button button-light" aria-label="Previous payment month" disabled={loading || (firstPaymentPeriod && selectedPaymentPeriod <= firstPaymentPeriod)} onClick={() => shiftPaymentPeriod(-1)}>‹</button>
                  <input
                    type="month"
                    aria-label="Select payment month"
                    value={selectedPaymentPeriod}
                    min={firstPaymentPeriod || undefined}
                    max={currentPaymentPeriod}
                    onChange={changePaymentPeriod}
                    disabled={loading}
                  />
                  <button type="button" className="button button-light" aria-label="Next payment month" disabled={loading || selectedPaymentPeriod >= currentPaymentPeriod} onClick={() => shiftPaymentPeriod(1)}>›</button>
                </div>
              </div>
            </div>
            {monthlyPaymentsLoading && !monthlyPaymentReport && (
              <p className="room-availability-empty" role="status">Loading payments for this month…</p>
            )}
            {monthlyPaymentReport && <>
              <div className="monthly-payment-totals" aria-label="Monthly rent totals">
                <article className="monthly-total-residents">
                  <span>Members in selected month</span>
                  <strong>{monthlyMemberCount}</strong>
                </article>
                <article className="monthly-total-filled-beds">
                  <span>Filled beds</span>
                  <strong>{monthlyMemberCount}</strong>
                </article>
                <article className="monthly-total-empty-beds">
                  <span>Empty beds</span>
                  <strong>{monthlyEmptyBeds ?? "—"}</strong>
                </article>
                <article><span>Total rent</span><strong>{formatCurrency(monthlyPaymentReport.totalRent)}</strong></article>
                <article><span>Rent collected</span><strong>{formatCurrency(monthlyPaymentReport.totalCollected)}</strong></article>
                <article><span>Remaining to collect</span><strong>{formatCurrency(monthlyPaymentReport.totalRemaining)}</strong></article>
              </div>
              <p className="monthly-bed-note">Bed occupancy uses the selected month’s members and your configured room capacity.</p>
              <div className="payment-list-heading">
                <div>
                  <p className="eyebrow">FOLLOW-UP</p>
                  <h3>Pending payments <span className="count-pill">{visiblePendingPayments.length}</span></h3>
                </div>
                <label className="payment-search">
                  <span className="visually-hidden">Search pending payments by resident name or room number</span>
                  <input
                    type="search"
                    aria-label="Search pending payments by resident name or room number"
                    placeholder="Search name or room number"
                    value={pendingPaymentSearchText}
                    onChange={(event) => setPendingPaymentSearchText(event.target.value)}
                  />
                </label>
              </div>
              {visiblePendingPayments.length === 0 ? (
                <p className="room-availability-empty">
                  {pendingPayments.length === 0
                    ? "No pending payments for this month."
                    : "No pending payments match that name or room number."}
                </p>
              ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>RESIDENT</th><th>ROOM / SHARING</th><th>MOBILE</th><th>RENT DATE</th><th>MONTHLY RENT</th><th>ACTION</th></tr>
                  </thead>
                  <tbody>
                    {visiblePendingPayments.map((payment) => (
                      <tr key={payment.residentId}>
                        <td data-label="Resident">
                          <div className="pending-payment-resident">
                            <button type="button" className="pending-resident-link" onClick={() => openResidentDetails({
                              id: payment.residentId,
                              name: payment.residentName,
                              roomNumber: payment.roomNumber,
                              sharing: payment.sharing,
                              rent: payment.rent,
                              joiningDate: payment.joiningDate,
                              mobileNumber: payment.mobileNumber,
                              hasPhoto: payment.hasPhoto
                            })}>
                              <ResidentAvatar resident={{
                                id: payment.residentId,
                                name: payment.residentName,
                                hasPhoto: payment.hasPhoto
                              }} credentials={credentials} className="avatar pending-payment-avatar" />
                              <span className="pending-payment-identity">
                                <strong>{payment.residentName}</strong>
                                <small>{payment.mobileNumber || "Mobile not added"}</small>
                              </span>
                            </button>
                            <div className="pending-payment-mobile-summary">
                              <span>Room {payment.roomNumber}{payment.sharing ? ` · ${sharingLabel(payment.sharing)}` : ""}</span>
                              <span>Due {formatCurrency(payment.remaining)}</span>
                            </div>
                            <button type="button" className="button button-primary pending-payment-mobile-action" disabled={loading} onClick={() => {
                              const [year, month] = selectedPaymentPeriod.split("-").map(Number);
                              openRentPayments({
                                id: payment.residentId,
                                name: payment.residentName,
                                roomNumber: payment.roomNumber,
                                rent: payment.rent,
                                joiningDate: payment.joiningDate
                              }, year, month, true);
                            }}>{payment.collected > 0 ? "Update payment" : "Record payment"}</button>
                          </div>
                        </td>
                        <td data-label="Room / sharing"><span className="room-tag">Room {payment.roomNumber} · {payment.sharing ? sharingLabel(payment.sharing) : "sharing not set"}</span></td>
                        <td data-label="Mobile">{payment.mobileNumber || "—"}</td>
                        <td data-label="Rent date">{payment.joiningDate ? Number(payment.joiningDate.slice(-2)) : "—"}</td>
                        <td data-label="Monthly rent">{formatCurrency(payment.rent)}</td>
                        <td data-label="Action"><button type="button" className="button button-primary record-payment-button" disabled={loading} onClick={() => {
                          const [year, month] = selectedPaymentPeriod.split("-").map(Number);
                          openRentPayments({
                            id: payment.residentId,
                            name: payment.residentName,
                            roomNumber: payment.roomNumber,
                            rent: payment.rent,
                            joiningDate: payment.joiningDate
                          }, year, month, true);
                        }}>{payment.collected > 0 ? "Update payment" : "Record payment"}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              )}
            </>}
          </section>
        ) : dashboardView === "TENANTS" && !(formOpen && editingId === null) ? (
        <section className="workspace">
          <article className="panel resident-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">DIRECTORY</p>
                <h2>{searchText.trim() ? "Search results" : selectedStatus === "ACTIVE" ? "Active members" : "Vacated members"} <span className="count-pill">{residentPage.totalElements}</span></h2>
              </div>
              <div className="directory-actions">
                <div className="tenant-status-filter" role="group" aria-label="Filter tenants">
                  {["ACTIVE", "VACATED"].map((status) => (
                    <button
                      type="button"
                      className={selectedStatus === status ? "active" : ""}
                      aria-pressed={selectedStatus === status}
                      key={status}
                      onClick={() => showResidentsByStatus(status)}
                    >{status === "ACTIVE" ? "Active" : "Vacated"}</button>
                  ))}
                </div>
                <form className="search-form" onSubmit={handleSearch}>
                  <span aria-hidden="true" className="search-icon">⌕</span>
                  <input
                    aria-label="Search residents"
                    placeholder="Search by name, father or room"
                    maxLength="100"
                    value={searchText}
                    onChange={(event) => {
                      setSearchText(event.target.value);
                      setResidentPageIndex(0);
                    }}
                  />
                  {searchText && <button type="button" className="clear-search" onClick={() => {
                    setSearchText("");
                    setResidentPageIndex(0);
                  }} aria-label="Clear search">×</button>}
                  <button type="submit" className="button button-search" disabled={residentLoading}>Search</button>
                </form>
              </div>
            </div>

            {residentLoading && residents.length === 0 ? (
              <div className="directory-loading" role="status">Loading residents…</div>
            ) : residents.length === 0 ? (
              <div className="empty-state">
                <div className="empty-illustration">⌂</div>
                <h3>{searchText.trim() ? "No matching tenants" : "Your tenant directory is ready"}</h3>
                <p>{searchText.trim() ? "Try another name or room number." : "Add your first tenant to start building your directory."}</p>
                {!searchText.trim() && <button className="button button-primary" onClick={startCreate}>Add resident</button>}
              </div>
            ) : (
              <div className="table-wrap">
                <table className="resident-directory-table">
                  <thead>
                    <tr><th>TENANT</th><th>ROOM / SHARING</th><th>RENT / MONTH</th><th>JOINED</th><th>STATUS</th><th>VACATED DATE</th><th>ACTION</th></tr>
                  </thead>
                  <tbody>
                    {residents.map((resident) => (
                      <tr key={resident.id}>
                        <td data-label="Resident">
                          <button type="button" className="resident-list-item" onClick={() => openResidentDetails(resident)}>
                            <ResidentAvatar resident={resident} credentials={credentials} className="avatar" />
                            <span className="resident-list-identity">
                              <strong>{resident.name}</strong>
                              <small>{resident.mobileNumber || "Mobile not added"}</small>
                            </span>
                            <span className="resident-list-open">View details →</span>
                          </button>
                        </td>
                        <td data-label="Room / sharing"><span className="room-tag">{resident.roomNumber} · {resident.sharing ? sharingLabel(resident.sharing) : "sharing not set"}</span></td>
                        <td data-label="Rent / month" className="rent-cell">₹{Number(resident.rent).toLocaleString("en-IN")}</td>
                        <td data-label="Joined">{resident.joiningDate}</td>
                        <td data-label="Status"><span className={`status-badge ${resident.status === "ACTIVE" ? "status-active" : "status-vacated"}`}><span />{resident.status === "ACTIVE" ? "Active" : "Vacated"}</span></td>
                        <td data-label="Vacated date">{resident.vacatedDate || "—"}</td>
                        <td data-label="Action">
                          {resident.status === "ACTIVE" && <button type="button" className="button button-light record-payment-button" disabled={loading} onClick={() => {
                            const [year, month] = selectedPaymentPeriod.split("-").map(Number);
                            openRentPayments(resident, year, month, true);
                          }}>Record payment</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!residentLoading && residentPage.totalElements > 0 && <div className="table-pagination">
              <span>
                Showing {residentPage.page * residentPage.size + 1}–{residentPage.page * residentPage.size + residents.length}
                {" "}of {residentPage.totalElements} residents
              </span>
              <div>
                <button
                  type="button"
                  className="button button-light"
                  disabled={residentPage.first || residentLoading}
                  onClick={() => setResidentPageIndex((page) => Math.max(page - 1, 0))}
                >Previous</button>
                <span>Page {residentPage.page + 1} of {Math.max(residentPage.totalPages, 1)}</span>
                <button
                  type="button"
                  className="button button-light"
                  disabled={residentPage.last || residentLoading}
                  onClick={() => setResidentPageIndex((page) => page + 1)}
                >Next</button>
              </div>
            </div>}
          </article>

        </section>
        ) : null}
        </>}

        {residentDetails && (
          <div className="resident-drawer-backdrop" onClick={() => setResidentDetails(null)}>
            <aside className="resident-drawer" role="dialog" aria-modal="true" aria-labelledby="resident-drawer-title" onClick={(event) => event.stopPropagation()}>
              <header className="resident-drawer-header">
                <div className="resident-drawer-title">
                  <ResidentAvatar resident={residentDetails} credentials={credentials} className="avatar resident-drawer-avatar" />
                  <div>
                    <p className="eyebrow">RESIDENT PROFILE</p>
                    <h2 id="resident-drawer-title">{residentDetails.name}</h2>
                    <span className={`status-badge ${residentDetails.status === "ACTIVE" ? "status-active" : residentDetails.status === "VACATED" ? "status-vacated" : ""}`}>
                      <span />{residentDetails.status === "ACTIVE" ? "Active" : residentDetails.status === "VACATED" ? "Vacated" : "Loading…"}
                    </span>
                  </div>
                </div>
                <button type="button" className="icon-button" onClick={() => setResidentDetails(null)} aria-label="Close resident details">×</button>
              </header>
              <div className="resident-drawer-scroll">
                {error && <div className="alert alert-error" role="alert">{error}</div>}
                <section className="resident-drawer-section">
                  <h3>Resident information</h3>
                  <dl className="resident-drawer-details">
                    <div><dt>Mobile number</dt><dd>{residentDetails.mobileNumber || "—"}</dd></div>
                    <div><dt>Father’s name</dt><dd>{residentDetails.fatherName || "—"}</dd></div>
                    <div><dt>Room / sharing</dt><dd>{residentDetails.roomNumber || "—"} · {residentDetails.sharing ? sharingLabel(residentDetails.sharing) : "—"}</dd></div>
                    <div><dt>Monthly rent</dt><dd>{formatCurrency(residentDetails.rent)}</dd></div>
                    <div><dt>Advance</dt><dd>{formatCurrency(residentDetails.advanceAmount)}</dd></div>
                    <div><dt>Joining date</dt><dd>{residentDetails.joiningDate || "—"}</dd></div>
                    <div><dt>Vacated date</dt><dd>{residentDetails.vacatedDate || "—"}</dd></div>
                  </dl>
                </section>
                <section className="resident-drawer-section">
                  <h3>Addresses</h3>
                  <dl className="resident-drawer-details resident-address-details">
                    <div><dt>Permanent address</dt><dd>{residentDetails.permanentAddress || "—"}</dd></div>
                    <div><dt>Company address</dt><dd>{residentDetails.companyAddress || "—"}</dd></div>
                  </dl>
                </section>
                <section className="resident-drawer-section">
                  <div className="resident-trend-heading">
                    <div><h3>Rent payment trend</h3><p>Payment status by month</p></div>
                    <div className="resident-trend-years">
                      <button type="button" className="button button-light" aria-label="Previous trend year" disabled={residentDetailsLoading || residentTrendYear <= Number(residentDetails.joiningDate.slice(0, 4))} onClick={() => changeResidentTrendYear(residentTrendYear - 1)}>‹</button>
                      <strong>{residentTrendYear}</strong>
                      <button type="button" className="button button-light" aria-label="Next trend year" disabled={residentDetailsLoading || residentTrendYear >= new Date().getFullYear()} onClick={() => changeResidentTrendYear(residentTrendYear + 1)}>›</button>
                    </div>
                  </div>
                  {residentDetailsLoading ? <p className="muted" role="status">Loading rent history…</p> : (
                    <div className="resident-trend-grid">
                      {Array.from({ length: 12 }, (_, index) => {
                        const month = index + 1;
                        const joining = new Date(`${residentDetails.joiningDate}T00:00:00`);
                        const period = new Date(residentTrendYear, index, 1);
                        const future = period > new Date(new Date().getFullYear(), new Date().getMonth(), 1);
                        if (period < new Date(joining.getFullYear(), joining.getMonth(), 1) || future) return null;
                        const payment = residentTrendPayments.find((entry) => entry.month === month);
                        return (
                          <div className={`resident-trend-month${payment?.paid ? " trend-paid" : " trend-unpaid"}`} key={month}>
                            <span>{new Date(residentTrendYear, index, 1).toLocaleString(undefined, { month: "short" })}</span>
                            <strong>{payment?.paid ? "Paid" : "Pending"}</strong>
                            {payment?.paid && <small>{formatCurrency(payment.amount)}</small>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
                <section className="resident-drawer-section">
                  <h3>Documents</h3>
                  <div className="resident-drawer-documents">
                    {residentDetails.hasPhoto
                      ?                       <button type="button" className="button button-light" onClick={() => { setResidentDetails(null); viewDocument(residentDetails, "photo"); }}>View photo</button>
                      : <span className="missing-document">No photo uploaded</span>}
                    {residentDetails.hasIdentityProof
                      ? <button type="button" className="button button-light" onClick={() => { setResidentDetails(null); viewDocument(residentDetails, "identity-proof"); }}>View identity proof</button>
                      : <span className="missing-document">No identity proof uploaded</span>}
                  </div>
                </section>
              </div>
              <footer className="resident-drawer-actions">
                {residentDetails.status === "ACTIVE" && <button type="button" className="resident-action-button action-history" disabled={loading || residentDetailsLoading} onClick={() => {
                  const [year, month] = selectedPaymentPeriod.split("-").map(Number);
                  openRentPayments(residentDetails, year, month, true);
                }}>Record payment</button>}
                <button type="button" className="resident-action-button action-edit" disabled={loading} onClick={() => { setResidentDetails(null); startEdit(residentDetails); }}>Edit</button>
                {residentDetails.status === "ACTIVE" && <button type="button" className="resident-action-button action-vacate" disabled={loading} onClick={() => markVacated(residentDetails)}>Vacate</button>}
                <button type="button" className="resident-action-button action-delete" disabled={loading} onClick={() => permanentlyDeleteResident(residentDetails)}>Delete</button>
              </footer>
            </aside>
          </div>
        )}

        {rentPaymentResident && (
          <div className={dashboardView === "RECORD_PAYMENT" ? "record-payment-page" : "dialog-backdrop"} onClick={() => {
            if (dashboardView !== "RECORD_PAYMENT") setRentPaymentResident(null);
          }}>
            <section className={`resident-dialog panel rent-payment-dialog${dashboardView === "RECORD_PAYMENT" ? " record-payment-content" : ""}`} role="dialog" aria-modal={dashboardView !== "RECORD_PAYMENT"} aria-labelledby="rent-payment-title" onClick={(event) => event.stopPropagation()}>
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">{dashboardView === "RECORD_PAYMENT" ? "RECORD PAYMENT" : "MONTHLY RENT"}</p>
                  <h2 id="rent-payment-title">{rentPaymentResident.name} · Room {rentPaymentResident.roomNumber}</h2>
                  <p className="muted">Record rent paid by month and keep a payment history.</p>
                </div>
                <button className={dashboardView === "RECORD_PAYMENT" ? "button button-light payment-page-back" : "icon-button"} onClick={() => {
                  setRentPaymentResident(null);
                  if (dashboardView === "RECORD_PAYMENT") navigateDashboard("PAYMENTS", true);
                }} aria-label="Close rent history">{dashboardView === "RECORD_PAYMENT" ? "Back to payments" : "×"}</button>
              </div>
              {error && <div className="alert alert-error dialog-alert" role="alert">{error}</div>}
              <div className="rent-year-selector">
                <button className="button button-light" disabled={loading || rentPaymentYear <= Number(rentPaymentResident.joiningDate.slice(0, 4))} onClick={() => openRentPayments(rentPaymentResident, rentPaymentYear - 1, null, dashboardView === "RECORD_PAYMENT")}>Previous year</button>
                <strong>{rentPaymentYear}</strong>
                <button className="button button-light" disabled={loading || rentPaymentYear >= new Date().getFullYear()} onClick={() => openRentPayments(rentPaymentResident, rentPaymentYear + 1, null, dashboardView === "RECORD_PAYMENT")}>Next year</button>
              </div>
              <p className="rent-history-start">Rent history starts from {new Date(`${rentPaymentResident.joiningDate}T00:00:00`).toLocaleString("en", { month: "long", year: "numeric" })}, the resident’s joining month.</p>
              <div className="rent-month-grid">
                {Array.from({ length: 12 }, (_, index) => index)
                  .filter((index) => {
                    const joiningDate = new Date(`${rentPaymentResident.joiningDate}T00:00:00`);
                    return rentPaymentYear > joiningDate.getFullYear()
                      || (rentPaymentYear === joiningDate.getFullYear() && index >= joiningDate.getMonth());
                  })
                  .map((index) => {
                  const month = index + 1;
                  const payment = rentPayments.find((record) => record.month === month);
                  const draftOpen = paymentDraft?.month === month;
                  return (
                    <article className={`rent-month-card${payment?.paid ? " rent-month-paid" : ""}`} key={month}>
                      <div className="rent-month-heading">
                        <strong>{new Date(rentPaymentYear, index, 1).toLocaleString("en", { month: "long" })}</strong>
                        <span className={`rent-payment-status${payment?.paid ? " is-paid" : payment?.amount ? " is-partial" : ""}`}>{payment?.paid ? "Paid" : payment?.amount ? "Partially paid" : "Unpaid"}</span>
                      </div>
                      {payment?.paid ? (
                        <div className="rent-payment-detail">
                          <span>₹{Number(payment.amount).toLocaleString("en-IN")} · {payment.method?.replace("_", " ")}</span>
                          <small>Paid {payment.paidDate}</small>
                        </div>
                      ) : <p className="rent-payment-detail">{payment?.amount ? `Collected ${formatCurrency(payment.amount)} · ` : "Monthly rent: "}{formatCurrency(rentPaymentResident.rent)}{payment?.amount ? ` remaining ${formatCurrency(Math.max(0, Number(rentPaymentResident.rent) - Number(payment.amount)))}` : ""}</p>}
                      {draftOpen ? (
                        <form className="rent-payment-form" onSubmit={saveRentPayment}>
                          <label>Amount (₹)<input type="number" min="0.01" step="0.01" required value={paymentDraft.amount} onChange={(event) => setPaymentDraft({ ...paymentDraft, amount: event.target.value })} /></label>
                          <label>Paid date<input type="date" required value={paymentDraft.paidDate} onChange={(event) => setPaymentDraft({ ...paymentDraft, paidDate: event.target.value })} /></label>
                          <label>Payment method<select required value={paymentDraft.method} onChange={(event) => setPaymentDraft({ ...paymentDraft, method: event.target.value })}><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank transfer</option><option value="OTHER">Other</option></select></label>
                          <div className="rent-card-actions">
                            <button type="button" className="button button-light" onClick={() => setPaymentDraft(null)}>Cancel</button>
                            <button type="submit" className="button button-primary" disabled={loading}>{loading ? "Saving…" : "Save payment"}</button>
                          </div>
                        </form>
                      ) : !payment?.paid && <button type="button" className="text-action" disabled={loading} onClick={() => setPaymentDraft({
                        month,
                        amount: payment?.amount ? String(Math.max(0, Number(rentPaymentResident.rent) - Number(payment.amount))) : String(rentPaymentResident.rent),
                        paidDate: payment?.paidDate || new Date().toISOString().slice(0, 10),
                        method: payment?.method || "CASH"
                      })}>{payment?.paid ? "Paid in full" : payment?.amount ? "Record another payment" : "Record payment"}</button>}
                    </article>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {formOpen && editingId !== null && residentForm}

        {viewerResident && (
          <div className="dialog-backdrop" onClick={() => { setViewerResident(null); setDocumentPreview(null); setDocumentError(""); }}>
            <section className="document-viewer panel" role="dialog" aria-modal="true" aria-labelledby="document-viewer-title" onClick={(event) => event.stopPropagation()}>
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">PRIVATE RESIDENT FILE</p>
                  <h2 id="document-viewer-title">{viewerResident.name} · {documentPreview?.title || "Resident document"}</h2>
                  <p className="muted">Room {viewerResident.roomNumber}. Visible to the signed-in owner only.</p>
                </div>
                <button className="icon-button" onClick={() => { setViewerResident(null); setDocumentPreview(null); setDocumentError(""); }} aria-label="Close file">×</button>
              </div>
              {documentError
                ? <div className="alert alert-error document-message" role="alert">{documentError}</div>
                : documentPreview
                  ? <div className="document-preview">
                    {documentPreview.contentType.startsWith("image/") ? (
                      <img src={documentPreview.url} alt={documentPreview.title} />
                    ) : (
                      <iframe title={documentPreview.title} src={documentPreview.url} />
                    )}
                  </div>
                  : <div className="document-message muted" role="status">Opening document…</div>}
            </section>
          </div>
        )}

        {profileOpen && (
          <div className="dialog-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loading) setProfileOpen(false);
          }}>
            <section className="resident-dialog profile-dialog" role="dialog" aria-modal="true" aria-labelledby="owner-profile-title">
              <div className="resident-dialog-heading">
                <p className="eyebrow">ACCOUNT DETAILS</p>
                <h2 id="owner-profile-title">My profile</h2>
                <p className="muted">{profileEditing ? "Edit your contact and property information." : "Your owner and property information."}</p>
                {!profileEditing && <button className="button button-primary profile-edit-button" type="button" onClick={startProfileEdit}>Edit profile</button>}
                <button className="icon-button profile-close" type="button" disabled={loading} onClick={() => setProfileOpen(false)} aria-label="Close profile">×</button>
              </div>
              <div className="resident-form profile-form">
                {error && <div className="alert alert-error" role="alert">{error}</div>}
                <div className="profile-summary">
                  <OwnerAvatar profile={profileForm} credentials={credentials} version={profilePhotoVersion} className="profile-avatar" />
                  <div>
                    <strong>{profileForm.ownerName || profileForm.pgName}</strong>
                    <span>{profileForm.pgName}</span>
                    <input ref={profilePhotoInput} className="visually-hidden" type="file" accept="image/jpeg,image/png" onChange={handleOwnerPhotoUpload} />
                    <button className="text-action profile-photo-action" type="button" disabled={loading} onClick={() => profilePhotoInput.current?.click()}>
                      {loading ? "Uploading…" : profileForm.hasProfilePhoto ? "Change profile photo" : "Add profile photo"}
                    </button>
                  </div>
                </div>
                {profileEditing ? (
                  <form onSubmit={handleProfileUpdate}>
                    <div className="auth-registration-grid">
                      <label>Owner name<input autoComplete="name" maxLength="100" required value={profileEditForm.ownerName} onChange={(event) => setProfileEditForm({ ...profileEditForm, ownerName: event.target.value })} /></label>
                      <label>Mobile number<span className="mobile-input"><b>+91</b><input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength="10" pattern="[6-9][0-9]{9}" required value={profileEditForm.mobileNumber} onChange={(event) => setProfileEditForm({ ...profileEditForm, mobileNumber: event.target.value.replace(/\D/g, "").slice(0, 10) })} /></span></label>
                      <label>Property name<input maxLength="100" required value={profileEditForm.pgName} onChange={(event) => setProfileEditForm({ ...profileEditForm, pgName: event.target.value })} /></label>
                      <fieldset className="occupancy-field">
                        <legend>Occupancy</legend>
                        <div className="occupancy-segmented" role="group" aria-label="Occupancy type">
                          {[["CO_LIVING", "Co-living"], ["BOYS", "Boys"], ["GIRLS", "Girls"]].map(([value, label]) => (
                            <button
                              type="button"
                              className={profileEditForm.propertyType === value ? "selected" : ""}
                              aria-pressed={profileEditForm.propertyType === value}
                              key={value}
                              onClick={() => setProfileEditForm({ ...profileEditForm, propertyType: value })}
                            >{label}</button>
                          ))}
                        </div>
                      </fieldset>
                      <label>Locality<input maxLength="100" required value={profileEditForm.locality} onChange={(event) => setProfileEditForm({ ...profileEditForm, locality: event.target.value })} /></label>
                      <label>City<input maxLength="100" required value={profileEditForm.city} onChange={(event) => setProfileEditForm({ ...profileEditForm, city: event.target.value })} /></label>
                    </div>
                    <p className="profile-email-note">Sign-in email: <strong>{profileForm.username}</strong></p>
                    <div className="form-footer-actions">
                      <button type="button" className="button button-light" disabled={loading} onClick={() => setProfileEditing(false)}>Cancel</button>
                      <button type="submit" className="button button-primary" disabled={loading}>{loading ? "Saving profile…" : "Save profile"}</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <dl className="owner-profile-details">
                      <div><dt>Owner name</dt><dd>{profileForm.ownerName || "—"}</dd></div>
                      <div><dt>Sign-in email</dt><dd>{profileForm.username || "—"}</dd></div>
                      <div><dt>Mobile number</dt><dd>{profileForm.mobileNumber ? `+91 ${profileForm.mobileNumber.replace(/^\+91/, "")}` : "—"}</dd></div>
                      <div><dt>Property name</dt><dd>{profileForm.pgName || "—"}</dd></div>
                      <div><dt>Occupancy</dt><dd>{profileForm.propertyType === "CO_LIVING" ? "Co-living" : profileForm.propertyType === "BOYS" ? "Boys" : profileForm.propertyType === "GIRLS" ? "Girls" : "—"}</dd></div>
                      <div><dt>Locality</dt><dd>{profileForm.locality || "—"}</dd></div>
                      <div><dt>City</dt><dd>{profileForm.city || "—"}</dd></div>
                    </dl>
                    <div className="form-footer-actions profile-view-actions">
                      <button type="button" className="button button-danger" disabled={loading} onClick={logout}>Sign out</button>
                      <button type="button" className="button button-light" disabled={loading} onClick={() => setProfileOpen(false)}>Close</button>
                    </div>
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        <footer className="page-footer"><span>haven<span className="brand-period">.</span></span> Resident management, made simpler.</footer>
      </div>
    </main>
  );
}

export default App;
