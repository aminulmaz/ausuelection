import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
// We don't need ReactDOM here, as main.jsx handles rendering
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
  Outlet,
  Navigate,
  NavLink, // Using NavLink for active styles
} from "react-router-dom";

// --- Import Firebase ---
import { initializeApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  increment,
  orderBy,
  limit,
} from "firebase/firestore";

// --- Import Charting ---
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

// --- Import Icons ---
import {
  LayoutDashboard,
  UserCheck,
  Building,
  Megaphone,
  LogOut,
  FileDown,
  Trash2,
  Check,
  X,
  Eye,
  Plus,
} from "lucide-react";

// --- Import PDF ---
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// --- 1. FIREBASE CONFIGURATION ---
// !!! REPLACE THIS WITH YOUR OWN FIREBASE CONFIG !!!
// --- 1. FIREBASE CONFIGURATION ---
const firebaseConfig = {
  apiKey: import.meta.env.VITE_API_KEY,
  authDomain: import.meta.env.VITE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_APP_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- 2. STYLES OBJECT (REMOVED) ---
// All styling is now handled by Tailwind CSS!

// --- 3. AUTHENTICATION CONTEXT ---
const AuthContext = createContext();

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("public"); // 'public', 'admin', 'official'
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true);
      if (user) {
        setUser(user);
        const adminDoc = await getDoc(doc(db, "admins", user.uid));
        if (adminDoc.exists()) {
          setRole("admin");
        } else {
          const officialDoc = await getDoc(doc(db, "officials", user.uid));
          if (officialDoc.exists()) {
            setRole("official");
          } else {
            setRole("public");
          }
        }
      } else {
        setUser(null);
        setRole("public");
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const value = { user, role, loading };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

// Custom hook to use auth context
const useAuth = () => {
  return useContext(AuthContext);
};

// --- 4. CUSTOM HOOKS ---
const useFirestoreCollection = (collectionName, q) => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let collectionRef = collection(db, collectionName);
    if (q) {
      collectionRef = q;
    }
    const unsubscribe = onSnapshot(
      collectionRef,
      (snapshot) => {
        const docs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setData(docs);
        setLoading(false);
      },
      (error) => {
        console.error("Error fetching collection: ", error);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [collectionName, q]);

  return { data, loading };
};

// --- 5. HELPER COMPONENTS ---

const LoadingSpinner = () => (
  <div className="flex justify-center items-center h-screen">
    <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-blue-600"></div>
  </div>
);

const Modal = ({ show, onClose, title, children }) => {
  if (!show) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex justify-between items-center border-b pb-3 mb-4">
          <h3 className="text-xl font-semibold">{title}</h3>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800"
          >
            <X size={24} />
          </button>
        </header>
        <div className="prose max-w-none">{children}</div>
      </div>
    </div>
  );
};

// --- 6. LAYOUT COMPONENTS ---

const PublicLayout = () => {
  const activeClass = "bg-blue-100 text-blue-700 rounded px-3 py-2";
  const inactiveClass = "hover:bg-gray-100 rounded px-3 py-2";

  return (
    <div className="container mx-auto p-4 max-w-6xl">
      <nav className="bg-white shadow-md rounded-lg p-4 flex justify-between items-center mb-6">
        <Link to="/" className="text-2xl font-bold text-blue-600">
          Student Election
        </Link>
        <div className="flex items-center space-x-4 font-medium">
          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? activeClass : inactiveClass)}
          >
            Live Results
          </NavLink>
          <NavLink
            to="/register"
            className={({ isActive }) => (isActive ? activeClass : inactiveClass)}
          >
            Register
          </NavLink>
          <Link
            to="/admin-login"
            className="bg-blue-50 text-blue-600 px-4 py-2 rounded font-semibold hover:bg-blue-100 transition"
          >
            Admin Login
          </Link>
          <Link
            to="/official-login"
            className="bg-gray-700 text-white px-4 py-2 rounded font-semibold hover:bg-gray-800 transition"
          >
            Official Login
          </Link>
        </div>
      </nav>
      <AnnouncementBox />
      <main>
        <Outlet />
      </main>
    </div>
  );
};

const AdminLayout = () => {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/admin-login");
  };

  const AdminNavLink = ({ to, icon, children }) => {
    const activeClass = "bg-blue-600 text-white";
    const inactiveClass = "text-gray-300 hover:bg-gray-700 hover:text-white";
    return (
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `flex items-center space-x-3 px-4 py-3 rounded-lg font-medium transition ${
            isActive ? activeClass : inactiveClass
          }`
        }
      >
        {icon}
        <span>{children}</span>
      </NavLink>
    );
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      <aside className="w-64 bg-gray-800 text-white p-4 flex flex-col">
        <h2 className="text-2xl font-semibold text-center py-4 mb-6">
          Admin Panel
        </h2>
        <nav className="flex-grow">
          <AdminNavLink to="/admin" icon={<LayoutDashboard size={20} />}>
            Dashboard
          </AdminNavLink>
          <AdminNavLink to="/admin/candidates" icon={<UserCheck size={20} />}>
            Candidates
          </AdminNavLink>
          <AdminNavLink to="/admin/booths" icon={<Building size={20} />}>
            Booths
          </AdminNavLink>
          <AdminNavLink to="/admin/announcements" icon={<Megaphone size={20} />}>
            Announcements
          </AdminNavLink>
        </nav>
        <button
          onClick={handleLogout}
          className="flex items-center justify-center space-x-2 bg-red-600 text-white px-4 py-3 rounded-lg font-semibold hover:bg-red-700 transition"
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </aside>
      <main className="flex-1 p-8">
        <Outlet />
      </main>
    </div>
  );
};

const OfficialLayout = () => {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/official-login");
  };

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <nav className="bg-white shadow-md rounded-lg p-4 flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-800">
          Voting Official Panel
        </h2>
        <button
          onClick={handleLogout}
          className="bg-red-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-red-700 transition flex items-center space-x-2"
        >
          <LogOut size={20} />
          <span>Logout</span>
        </button>
      </nav>
      <main>
        <Outlet />
      </main>
    </div>
  );
};

// --- 7. PROTECTED ROUTE COMPONENTS ---

const AdminRoute = () => {
  const { role, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (role !== "admin") return <Navigate to="/admin-login" replace />;
  return <AdminLayout />;
};

const OfficialRoute = () => {
  const { role, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (role !== "official") return <Navigate to="/official-login" replace />;
  return <OfficialLayout />;
};

// --- 8. PUBLIC PAGES ---

const AnnouncementBox = () => {
  const q = query(
    collection(db, "announcements"),
    orderBy("createdAt", "desc"),
    limit(1)
  );
  const { data: announcements, loading } = useFirestoreCollection(
    "announcements",
    q
  );

  if (loading || announcements.length === 0) {
    return null;
  }

  return (
    <div className="bg-blue-100 border-l-4 border-blue-500 text-blue-700 p-4 rounded-md mb-6 shadow">
      <strong className="font-bold">Latest Announcement: </strong>
      <span>{announcements[0].text}</span>
    </div>
  );
};

const LiveResults = () => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchResults = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, "candidates"),
        where("status", "==", "Approved"),
        orderBy("position"),
        orderBy("votes", "desc")
      );
      const querySnapshot = await getDocs(q);
      const docs = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setCandidates(docs);
    } catch (error) {
      console.error("Error fetching results: ", error);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchResults();
  }, []);

  return (
    <div className="bg-white shadow-lg rounded-lg p-6">
      <header className="flex justify-between items-center border-b pb-4 mb-4">
        <h2 className="text-2xl font-semibold">Live Election Results</h2>
        <button
          onClick={fetchResults}
          disabled={loading}
          className="bg-blue-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50"
        >
          {loading ? "Refreshing..." : "Refresh Results"}
        </button>
      </header>

      {loading ? (
        <p>Loading results...</p>
      ) : candidates.length === 0 ? (
        <p>No results to display yet. Votes will appear here as they are counted.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-max text-left">
            <thead className="border-b-2 border-gray-300">
              <tr>
                <th className="py-3 px-4 font-semibold text-gray-600">Position</th>
                <th className="py-3 px-4 font-semibold text-gray-600">Candidate Name</th>
                <th className="py-3 px-4 font-semibold text-gray-600 text-center">Total Votes</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id} className="border-b hover:bg-gray-50">
                  <td className="py-4 px-4">{c.position}</td>
                  <td className="py-4 px-4 font-medium text-gray-900">{c.name}</td>
                  <td className="py-4 px-4 text-center text-xl font-bold text-blue-600">
                    {c.votes}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};


const CandidateRegistration = () => {
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [manifesto, setManifesto] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !position || !manifesto) {
      setError("Please fill out all fields.");
      return;
    }
    setLoading(true);
    setMessage("");
    setError("");

    try {
      await addDoc(collection(db, "candidates"), {
        name,
        position,
        manifesto,
        status: "Pending",
        votes: 0,
        createdAt: serverTimestamp(),
      });
      setMessage("Application submitted successfully! It is pending review.");
      setName("");
      setPosition("");
      setManifesto("");
    } catch (err) {
      console.error("Error submitting application: ", err);
      setError("Error submitting application. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="bg-white shadow-lg rounded-lg p-8 max-w-2xl mx-auto">
      <h2 className="text-3xl font-semibold text-center mb-2">Register as a Candidate</h2>
      <p className="text-center text-gray-600 mb-6">
        Fill out the form below to submit your application for the student election.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">Full Name:</label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Jane Doe"
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>

        <div>
          <label htmlFor="position" className="block text-sm font-medium text-gray-700 mb-1">Position:</label>
          <input
            id="position"
            type="text"
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            placeholder="e.g., President, Treasurer"
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>

        <div>
          <label htmlFor="manifesto" className="block text-sm font-medium text-gray-700 mb-1">Manifesto / Platform:</label>
          <textarea
            id="manifesto"
            value={manifesto}
            onChange={(e) => setManifesto(e.target.value)}
            placeholder="What do you stand for? What are your goals?"
            className="w-full p-3 border rounded-lg min-h-[120px]"
            required
          />
        </div>

        <button 
          type="submit" 
          disabled={loading} 
          className="w-full bg-blue-600 text-white py-3 px-5 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50"
        >
          {loading ? "Submitting..." : "Submit Application"}
        </button>

        {message && <p className="text-green-600 text-center">{message}</p>}
        {error && <p className="text-red-600 text-center">{error}</p>}
      </form>
    </div>
  );
};

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { role } = useAuth();

  useEffect(() => {
    if (role === "admin") navigate("/admin");
  }, [role, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate("/admin");
    } catch (error) {
      console.error("Admin login error: ", error);
      setError("Invalid email or password. You must be a registered admin.");
    }
    setLoading(false);
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white p-8 rounded-lg shadow-xl">
      <h2 className="text-3xl font-semibold text-center mb-6">Admin Login</h2>
      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email:</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Password:</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>
        <button 
          type="submit" 
          disabled={loading} 
          className="w-full bg-blue-600 text-white py-3 px-5 rounded-lg font-semibold hover:bg-blue-700 transition disabled:opacity-50"
        >
          {loading ? "Logging in..." : "Login as Admin"}
        </button>
        {error && <p className="text-red-600 text-center">{error}</p>}
      </form>
    </div>
  );
};

const OfficialLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { role } = useAuth();

  useEffect(() => {
    if (role === "official") navigate("/official");
  }, [role, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate("/official");
    } catch (error) {
      console.error("Official login error: ", error);
      setError("Invalid email or password. You must be a registered official.");
    }
    setLoading(false);
  };

  return (
    <div className="max-w-md mx-auto my-12 bg-white p-8 rounded-lg shadow-xl">
      <h2 className="text-3xl font-semibold text-center mb-6">Official Login</h2>
      <form onSubmit={handleLogin} className="space-y-4">
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email:</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Password:</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full p-3 border rounded-lg"
            required
          />
        </div>
        <button 
          type="submit" 
          disabled={loading} 
          className="w-full bg-gray-700 text-white py-3 px-5 rounded-lg font-semibold hover:bg-gray-800 transition disabled:opacity-50"
        >
          {loading ? "Logging in..." : "Login as Official"}
        </button>
        {error && <p className="text-red-600 text-center">{error}</p>}
      </form>
    </div>
  );
};

// --- 9. ADMIN PAGES ---

const AdminDashboard = () => {
  const { data: candidates, loading: candidatesLoading } =
    useFirestoreCollection("candidates");

  if (candidatesLoading) return <p>Loading dashboard...</p>;

  const totalCandidates = candidates.length;
  const pendingCandidates = candidates.filter(
    (c) => c.status === "Pending"
  ).length;

  const approvedCandidates = candidates.filter((c) => c.status === "Approved");
  const resultsByPosition = approvedCandidates.reduce((acc, candidate) => {
    const { position } = candidate;
    if (!acc[position]) {
      acc[position] = [];
    }
    acc[position].push({
      name: candidate.name,
      votes: candidate.votes,
    });
    return acc;
  }, {});

  return (
    <>
      <h1 className="text-3xl font-semibold mb-6">Admin Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="bg-white p-6 rounded-lg shadow-lg">
          <div className="text-5xl font-bold text-blue-600">{totalCandidates}</div>
          <div className="text-lg text-gray-600">Total Candidates</div>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-lg">
          <div className="text-5xl font-bold text-orange-500">{pendingCandidates}</div>
          <div className="text-lg text-gray-600">Pending Candidates</div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-lg">
        <h3 className="text-xl font-semibold mb-4">Votes by Position</h3>
        {Object.keys(resultsByPosition).length === 0 ? (
           <p>No approved candidates with votes yet.</p>
        ) : (
           Object.entries(resultsByPosition).map(([position, data]) => (
              <div key={position} className="mb-6">
                <h4 className="text-lg font-semibold text-gray-700 mb-2">{position}</h4>
                <div style={{ height: "250px" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="votes" fill="#3B82F6" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
          ))
        )}
      </div>
    </>
  );
};

const CandidateManagement = () => {
  const { data: candidates, loading } = useFirestoreCollection(
    "candidates",
    query(collection(db, "candidates"), orderBy("createdAt", "desc"))
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [manifesto, setManifesto] = useState("");

  const handleUpdateStatus = async (id, status) => {
    try {
      await updateDoc(doc(db, "candidates", id), { status });
    } catch (error) {
      console.error("Error updating status: ", error);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this candidate?")) {
      try {
        await deleteDoc(doc(db, "candidates", id));
      } catch (error) {
        console.error("Error deleting candidate: ", error);
      }
    }
  };

  const showManifesto = (text) => {
    setManifesto(text);
    setModalOpen(true);
  };

  const downloadPDF = () => {
    const approvedCandidates = candidates.filter(
      (c) => c.status === "Approved"
    );
    const doc = new jsPDF();
    doc.text("Approved Candidates & Vote Counts", 14, 16);
    autoTable(doc, {
      head: [["Name", "Position", "Votes"]],
      body: approvedCandidates.map((c) => [c.name, c.position, c.votes]),
      startY: 20,
    });
    doc.save("approved-candidates.pdf");
  };

  const statusColor = (status) => {
    switch (status) {
      case 'Approved': return 'text-green-600';
      case 'Rejected': return 'text-red-600';
      default: return 'text-orange-500';
    }
  };

  return (
    <>
      <Modal
        show={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Candidate Manifesto"
      >
        {manifesto}
      </Modal>

      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-semibold">Candidate Management</h1>
        <button 
          onClick={downloadPDF} 
          className="bg-blue-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-blue-700 transition flex items-center space-x-2"
        >
          <FileDown size={18} /> <span>Download PDF</span>
        </button>
      </div>

      <div className="bg-white shadow-lg rounded-lg overflow-hidden">
        {loading ? (
          <p className="p-4">Loading candidates...</p>
        ) : (
          <table className="w-full min-w-max text-left">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="py-3 px-4 font-semibold text-gray-600">Name</th>
                <th className="py-3 px-4 font-semibold text-gray-600">Position</th>
                <th className="py-3 px-4 font-semibold text-gray-600">Status</th>
                <th className="py-3 px-4 font-semibold text-gray-600">Votes</th>
                <th className="py-3 px-4 font-semibold text-gray-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id} className="border-b hover:bg-gray-50">
                  <td className="py-3 px-4 font-medium text-gray-900">{c.name}</td>
                  <td className="py-3 px-4">{c.position}</td>
                  <td className="py-3 px-4">
                    <span className={`font-bold ${statusColor(c.status)}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-bold">{c.votes}</td>
                  <td className="py-3 px-4">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => showManifesto(c.manifesto)}
                        className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition"
                        title="View Manifesto"
                      >
                        <Eye size={16} />
                      </button>
                      {c.status === "Pending" && (
                        <>
                          <button
                            onClick={() => handleUpdateStatus(c.id, "Approved")}
                            className="p-2 bg-green-100 text-green-600 rounded-lg hover:bg-green-200 transition"
                            title="Approve"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            onClick={() => handleUpdateStatus(c.id, "Rejected")}
                            className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition"
                            title="Reject"
                          >
                            <X size={16} />
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
};

const BoothManagement = () => {
  const { data: booths, loading } = useFirestoreCollection("booths");
  const [name, setName] = useState("");
  const [departments, setDepartments] = useState("");

  const handleAddBooth = async (e) => {
    e.preventDefault();
    if (!name || !departments) return;
    try {
      const deptArray = departments.split(",").map((d) => d.trim());
      await addDoc(collection(db, "booths"), { name, departments: deptArray });
      setName("");
      setDepartments("");
    } catch (error) {
      console.error("Error adding booth: ", error);
    }
  };

  const handleDeleteBooth = async (id) => {
    if (window.confirm("Are you sure you want to delete this booth?")) {
      try {
        await deleteDoc(doc(db, "booths", id));
      } catch (error) {
        console.error("Error deleting booth: ", error);
      }
    }
  };

  const downloadPDF = () => {
    const doc = new jsPDF();
    doc.text("Polling Booths and Assigned Departments", 14, 16);
    autoTable(doc, {
      head: [["Booth Name", "Assigned Departments"]],
      body: booths.map((b) => [b.name, b.departments.join(", ")]),
      startY: 20,
    });
    doc.save("booths.pdf");
  };

  return (
    <>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-semibold">Booth Management</h1>
        <button 
          onClick={downloadPDF}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg font-semibold hover:bg-blue-700 transition flex items-center space-x-2"
        >
          <FileDown size={18} /> <span>Download PDF</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <form onSubmit={handleAddBooth} className="md:col-span-1 bg-white p-6 rounded-lg shadow-lg space-y-4">
          <h3 className="text-xl font-semibold mb-2">Create New Booth</h3>
          <div>
            <label htmlFor="boothname" className="block text-sm font-medium text-gray-700 mb-1">Booth Name:</label>
            <input
              id="boothname"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Science Wing"
              className="w-full p-3 border rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="boothdepts" className="block text-sm font-medium text-gray-700 mb-1">Assigned Departments (comma-separated):</label>
            <input
              id="boothdepts"
              type="text"
              value={departments}
              onChange={(e) => setDepartments(e.target.value)}
              placeholder="e.g., Physics, Chemistry, Biology"
              className="w-full p-3 border rounded-lg"
            />
          </div>
          <button 
            type="submit"
            className="w-full bg-blue-600 text-white py-3 px-5 rounded-lg font-semibold hover:bg-blue-700 transition flex items-center justify-center space-x-2"
          >
            <Plus size={18} /> <span>Create Booth</span>
          </button>
        </form>

        <div className="md:col-span-2 bg-white shadow-lg rounded-lg overflow-hidden">
          <h3 className="text-xl font-semibold p-6">Current Booths</h3>
          {loading ? (
            <p className="p-6">Loading booths...</p>
          ) : (
            <table className="w-full text-left">
              <thead className="border-b bg-gray-50">
                <tr>
                  <th className="py-3 px-6 font-semibold text-gray-600">Booth Name</th>
                  <th className="py-3 px-6 font-semibold text-gray-600">Assigned Departments</th>
                  <th className="py-3 px-6 font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {booths.map((booth) => (
                  <tr key={booth.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-6 font-medium">{booth.name}</td>
                    <td className="py-3 px-6">{booth.departments.join(", ")}</td>
                    <td className="py-3 px-6">
                      <button
                        onClick={() => handleDeleteBooth(booth.id)}
                        className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
};

const AnnouncementManagement = () => {
  const { data: announcements, loading } = useFirestoreCollection(
    "announcements",
    query(collection(db, "announcements"), orderBy("createdAt", "desc"))
  );
  const [text, setText] = useState("");

  const handleAddAnnouncement = async (e) => {
    e.preventDefault();
    if (!text) return;
    try {
      await addDoc(collection(db, "announcements"), {
        text,
        createdAt: serverTimestamp(),
      });
      setText("");
    } catch (error) {
      console.error("Error adding announcement: ", error);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this announcement?")) {
      try {
        await deleteDoc(doc(db, "announcements", id));
      } catch (error) {
        console.error("Error deleting announcement: ", error);
      }
    }
  };

  return (
    <>
      <h1 className="text-3xl font-semibold mb-6">Announcement Management</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <form onSubmit={handleAddAnnouncement} className="md:col-span-1 bg-white p-6 rounded-lg shadow-lg space-y-4">
          <h3 className="text-xl font-semibold mb-2">Create New Announcement</h3>
          <div>
            <label htmlFor="announcement" className="block text-sm font-medium text-gray-700 mb-1">Announcement Text:</label>
            <textarea
              id="announcement"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write your announcement..."
              className="w-full p-3 border rounded-lg min-h-[120px]"
            />
          </div>
          <button 
            type="submit"
            className="w-full bg-blue-600 text-white py-3 px-5 rounded-lg font-semibold hover:bg-blue-700 transition flex items-center justify-center space-x-2"
          >
            <Megaphone size={18} /> <span>Post Announcement</span>
          </button>
        </form>

        <div className="md:col-span-2 bg-white shadow-lg rounded-lg overflow-hidden">
          <h3 className="text-xl font-semibold p-6">Posted Announcements</h3>
          {loading ? (
            <p className="p-6">Loading...</p>
          ) : (
            <table className="w-full text-left">
              <thead className="border-b bg-gray-50">
                <tr>
                  <th className="py-3 px-6 font-semibold text-gray-600">Announcement Text</th>
                  <th className="py-3 px-6 font-semibold text-gray-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {announcements.map((a) => (
                  <tr key={a.id} className="border-b hover:bg-gray-50">
                    <td className="py-3 px-6 whitespace-pre-wrap">{a.text}</td>
                    <td className="py-3 px-6">
                      <button
                        onClick={() => handleDelete(a.id)}
                        className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition"
                        title="Delete"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
};

// --- 10. OFFICIAL PAGES ---

const OfficialDashboard = () => {
  const q = query(
    collection(db, "candidates"),
    where("status", "==", "Approved"),
    orderBy("position")
  );
  const { data: candidates, loading } = useFirestoreCollection("candidates", q);

  const [voteInputs, setVoteInputs] = useState({});

  useEffect(() => {
    if (candidates.length > 0) {
      const initialInputs = candidates.reduce((acc, c) => {
        acc[c.id] = c.votes.toString();
        return acc;
      }, {});
      setVoteInputs(initialInputs);
    }
  }, [candidates]);

  const handleInputChange = (id, value) => {
    setVoteInputs(prev => ({ ...prev, [id]: value }));
  };

  const handleUpdateVote = async (id, candidateName, currentVotes) => {
    const newVoteString = voteInputs[id];
    if (!newVoteString) return;

    const newVoteCount = parseInt(newVoteString, 10);

    if (isNaN(newVoteCount) || newVoteCount < 0) {
      alert("Please enter a valid, non-negative number.");
      return;
    }

    if (newVoteCount < currentVotes) {
      alert("You cannot decrease the vote count.");
      handleInputChange(id, currentVotes.toString());
      return;
    }

    try {
      await updateDoc(doc(db, "candidates", id), { votes: newVoteCount });
      alert(`Successfully updated ${candidateName}'s votes to ${newVoteCount}.`);
    } catch (error) {
      console.error("Error updating vote: ", error);
      alert("Error updating vote. Please try again.");
    }
  };
  
  return (
    <>
      <h1 className="text-3xl font-semibold mb-6">Vote Tally Management</h1>
      <div className="bg-blue-100 border-l-4 border-blue-500 text-blue-700 p-4 rounded-md mb-6 shadow">
        Enter the new <strong>total vote count</strong> for a candidate and click "Update".
        The count can only be increased or stay the same.
      </div>

      <div className="bg-white shadow-lg rounded-lg overflow-hidden">
        {loading ? (
          <p className="p-6">Loading approved candidates...</p>
        ) : (
          <table className="w-full min-w-max text-left">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="py-3 px-6 font-semibold text-gray-600">Candidate Name</th>
                <th className="py-3 px-6 font-semibold text-gray-600">Position</th>
                <th className="py-3 px-6 font-semibold text-gray-600 text-center">Current Votes</th>
                <th className="py-3 px-6 font-semibold text-gray-600 w-40">Set New Total</th>
                <th className="py-3 px-6 font-semibold text-gray-600 w-32">Action</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id} className="border-b hover:bg-gray-50">
                  <td className="py-3 px-6 font-medium">{c.name}</td>
                  <td className="py-3 px-6">{c.position}</td>
                  <td className="py-3 px-6 text-center text-xl font-bold">
                    {c.votes}
                  </td>
                  <td className="py-3 px-6">
                    <input
                      type="number"
                      value={voteInputs[c.id] || ''}
                      onChange={(e) => handleInputChange(c.id, e.target.value)}
                      min={c.votes}
                      className="w-full p-2 border rounded-lg text-center"
                    />
                  </td>
                  <td className="py-3 px-6">
                    <button
                      onClick={() => handleUpdateVote(c.id, c.name, c.votes)}
                      className="w-full bg-green-600 text-white py-2 px-4 rounded-lg font-semibold hover:bg-green-700 transition"
                    >
                      Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
};

// --- 11. MAIN APP COMPONENT & ROUTER ---
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<PublicLayout />}>
            <Route index element={<LiveResults />} />
            <Route path="register" element={<CandidateRegistration />} />
            <Route path="admin-login" element={<AdminLogin />} />
            <Route path="official-login" element={<OfficialLogin />} />
          </Route>

          {/* Admin Routes */}
          <Route path="/admin" element={<AdminRoute />}>
            <Route index element={<AdminDashboard />} />
            <Route path="candidates" element={<CandidateManagement />} />
            <Route path="booths" element={<BoothManagement />} />
            <Route path="announcements" element={<AnnouncementManagement />} />
          </Route>

          {/* Official Routes */}
          <Route path="/official" element={<OfficialRoute />}>
            <Route index element={<OfficialDashboard />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}