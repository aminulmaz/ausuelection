import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, Label
} from 'recharts';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { 
  Users, LayoutDashboard, UserCheck, Vote, Megaphone, LogOut, Menu, X, Shield, BarChart2, 
  FileText, Plus, Trash2, Check, XCircle, Download, Send, Building, Loader2, LifeBuoy
} from 'lucide-react';
// CSS is now imported via src/index.css, which is loaded by main.jsx

// --- Firebase Imports ---
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  onSnapshot, 
  addDoc, 
  doc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  Timestamp,
  orderBy,
  getDoc 
} from 'firebase/firestore';
import { setLogLevel } from 'firebase/app'; 

// --- Firebase Configuration ---
// IMPORTANT: Replace this with your project's credentials!
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// --- Firebase Initialization ---
let app, auth, db;
try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  // setLogLevel('debug'); 
} catch (error) {
  console.error("Firebase initialization error:", error);
}

// --- App ID (Used for Firestore paths) ---
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Database Paths ---
const getCollectionPath = (collectionName) => `artifacts/${appId}/public/data/${collectionName}`;
const candidatesCollection = collection(db, getCollectionPath('candidates'));
const votersCollection = collection(db, getCollectionPath('voters'));
const boothsCollection = collection(db, getCollectionPath('booths'));
const announcementsCollection = collection(db, getCollectionPath('announcements'));
const adminsCollection = collection(db, 'admins'); // Root collection
const officialsCollection = collection(db, 'officials'); // Root collection


// --- Main App Component ---
export default function App() {
  const [page, setPage] = useState('live-results');
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOfficial, setIsOfficial] = useState(false);
  const [error, setError] = useState(null);
  
  // Data state
  const [candidates, setCandidates] = useState([]);
  const [voters, setVoters] = useState([]);
  const [booths, setBooths] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState(null);

  // Auth State Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthLoading(true);
      if (user) {
        setUser(user);
        // Check user role
        try {
          // Check for Admin
          const adminRef = doc(adminsCollection, user.uid);
          const adminDoc = await getDoc(adminRef);
          
          if (adminDoc.exists()) {
            console.log("User is Admin");
            setIsAdmin(true);
            setIsOfficial(false);
            setPage('dashboard');
          } else {
            // Check for Official
            const officialRef = doc(officialsCollection, user.uid);
            const officialDoc = await getDoc(officialRef);
            
            if (officialDoc.exists()) {
              console.log("User is Official");
              setIsAdmin(false);
              setIsOfficial(true);
              setPage('official-dashboard');
            } else {
              // Not an admin or official, treat as public
              console.log("User is not authorized. Signing out.");
              setIsAdmin(false);
              setIsOfficial(false);
              setPage('live-results');
              await signOut(auth); // Sign out unauthorized user
            }
          }
        } catch (e) {
          console.error("Error checking user role:", e);
          setError("Could not verify your user role.");
          setIsAdmin(false);
          setIsOfficial(false);
          await signOut(auth);
        }
      } else {
        setUser(null);
        setIsAdmin(false);
        setIsOfficial(false);
        // Default to live results if not logged in
        if (page === 'dashboard' || page === 'official-dashboard') {
          setPage('live-results');
        }
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Public Data Listeners (Announcements & Candidates)
  useEffect(() => {
    setDataLoading(true);
    const errors = {};

    const candidateQuery = query(candidatesCollection, orderBy('votes', 'desc'));
    const unsubCandidates = onSnapshot(candidateQuery, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setCandidates(data);
      }, 
      (error) => {
        console.error("Error listening to candidates:", error);
        errors['candidates'] = error.message;
        setDataError(prev => ({...prev, ...errors}));
      }
    );

    const announcementQuery = query(announcementsCollection, orderBy('createdAt', 'desc'));
    const unsubAnnouncements = onSnapshot(announcementQuery, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setAnnouncements(data);
      }, 
      (error) => {
        console.error("Error listening to announcements:", error);
        errors['announcements'] = error.message;
        setDataError(prev => ({...prev, ...errors}));
      }
    );

    setDataLoading(false); 

    return () => {
      unsubCandidates();
      unsubAnnouncements();
    };
  }, []);

  // Admin-Specific Data Listeners
  useEffect(() => {
    if (!isAdmin) {
      setVoters([]); // Clear sensitive data if not admin
      setBooths([]); // Clear sensitive data if not admin
      return; 
    }
    
    console.log("Admin is logged in, attaching admin listeners...");
    const errors = {};

    const unsubVoters = onSnapshot(votersCollection, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setVoters(data);
      }, 
      (error) => {
        console.error("Error listening to voters:", error.message);
        errors['voters'] = error.message;
        setDataError(prev => ({...prev, ...errors}));
      }
    );

    const unsubBooths = onSnapshot(boothsCollection, 
      (snapshot) => {
        const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setBooths(data);
      }, 
      (error) => {
        console.error("Error listening to booths:", error.message);
        errors['booths'] = error.message;
        setDataError(prev => ({...prev, ...errors}));
      }
    );

    return () => {
      unsubVoters();
      unsubBooths();
    };
  }, [isAdmin]); // Re-run if admin status changes

  // --- Loading States ---
  if (authLoading || (isAdmin && dataLoading && voters.length === 0)) {
    return <FullPageLoader />;
  }
  
  // --- Handlers ---
  const handleLogin = async (email, password, role) => {
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      // Auth listener will handle role check and navigation
    } catch (error) {
      console.error(`${role} login error:`, error);
      setError(error.message);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setPage('live-results');
  };

  // --- Render Logic ---
  // Admin is logged in
  if (user && isAdmin) {
    return (
      <AdminLayout 
        page={page} 
        setPage={setPage} 
        handleLogout={handleLogout} 
        userEmail={user.email}
        candidates={candidates}
        voters={voters}
        booths={booths}
        setBooths={setBooths}
        announcements={announcements}
      />
    );
  }
  
  // Official is logged in
  if (user && isOfficial) {
     return (
       <OfficialDashboard 
         handleLogout={handleLogout} 
         userEmail={user.email} 
         candidates={candidates}
       />
     );
  }

  // Public / Logged-out state
  return (
    <div className="min-h-screen bg-gray-100">
      <PublicHeader page={page} setPage={setPage} />
      <div className="container mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        <main className="lg:col-span-3">
          {page === 'live-results' && <LiveResultsPage candidates={candidates} />}
          {page === 'candidate-register' && <CandidateRegistrationPage />}
          {page === 'admin-login' && <LoginPage role="Admin" onLogin={handleLogin} error={error} />}
          {page === 'official-login' && <LoginPage role="Official" onLogin={handleLogin} error={error} />}
        </main>
        <aside className="lg:col-span-1">
          <AnnouncementBox announcements={announcements} />
        </aside>
      </div>
    </div>
  );
}

// --- Loading Component ---
function FullPageLoader() {
  return (
    <div className="h-screen w-screen flex flex-col items-center justify-center bg-gray-50 text-gray-700">
      <Loader2 className="animate-spin text-primary-DEFAULT" size={48} />
      <h2 className="mt-4 text-xl font-semibold">Loading Election Portal...</h2>
      <p className="text-gray-500">Please wait a moment.</p>
    </div>
  );
}

// --- Public Header ---
function PublicHeader({ page, setPage }) {
  return (
    <nav className="bg-gradient-to-r from-primary-dark to-primary-DEFAULT text-white shadow-lg sticky top-0 z-50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <a href="#" onClick={() => setPage('live-results')} className="flex items-center space-x-3">
            <LifeBuoy size={32} />
            <span className="text-2xl font-bold">Student Union Election</span>
          </a>
          <div className="hidden md:flex items-center space-x-2">
            <PublicNavButton
              text="Live Results"
              icon={<BarChart2 size={18} />}
              isActive={page === 'live-results'}
              onClick={() => setPage('live-results')}
            />
            <PublicNavButton
              text="Candidate"
              icon={<UserCheck size={18} />}
              isActive={page === 'candidate-register'}
              onClick={() => setPage('candidate-register')}
            />
            <PublicNavButton
              text="Official"
              icon={<Shield size={18} />}
              isActive={page === 'official-login'}
              onClick={() => setPage('official-login')}
            />
            <PublicNavButton
              text="Admin"
              icon={<Users size={18} />}
              isActive={page === 'admin-login'}
              onClick={() => setPage('admin-login')}
            />
          </div>
          {/* Mobile menu button could be added here */}
        </div>
      </div>
    </nav>
  );
}

// Reusable Nav Button for Header
const PublicNavButton = ({ text, icon, isActive, onClick }) => (
  <button
    onClick={onClick}
    className={`
      flex items-center space-x-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors
      ${isActive 
        ? 'bg-white bg-opacity-100 text-primary-dark' 
        : 'text-white hover:bg-white hover:bg-opacity-20'
      }
    `}
  >
    {icon}
    <span>{text}</span>
  </button>
);


// --- Public Pages ---

function LiveResultsPage({ candidates }) {
  const approvedCandidates = candidates.filter(c => c.status === 'Approved');
  
  const { positionData, totalVotes } = useMemo(() => {
    const data = {};
    let total = 0;
    approvedCandidates.forEach(c => {
      if (!data[c.position]) {
        data[c.position] = [];
      }
      data[c.position].push(c);
      total += c.votes;
    });
    return { positionData: data, totalVotes: total }; 
  }, [approvedCandidates]);

  if (approvedCandidates.length === 0) {
    return (
      <div className="card">
        <div className="card-body text-center p-12">
          <h3 className="text-2xl font-semibold">No results yet.</h3>
          <p className="text-gray-500 mt-2">Check back later! Approved candidates will appear here as vote counting begins.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="card">
        <div className="card-body text-center">
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Votes Cast</h2>
            <p className="text-5xl font-bold text-primary-dark mt-2">{totalVotes}</p>
        </div>
      </div>
      {Object.entries(positionData).map(([position, candidatesInPos]) => (
        <div className="card" key={position}>
          <div className="card-header">
            <h3 className="text-xl font-semibold">Results: {position}</h3>
          </div>
          <div className="card-body">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={candidatesInPos} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" />
                <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="votes" fill="#06b6d4" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
    </div>
  );
}

function CandidateRegistrationPage() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    position: '',
    manifesto: ''
  });
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.position || !formData.manifesto) {
      setError("Please fill out all fields.");
      return;
    }
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await addDoc(candidatesCollection, {
        ...formData,
        status: 'Pending',
        votes: 0,
        createdAt: Timestamp.now()
      });
      setSuccess("Your application has been submitted! An admin will review it shortly.");
      setFormData({ name: '', email: '', position: '', manifesto: '' });
    } catch (err) {
      console.error("Error submitting application:", err);
      setError("Failed to submit application. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="max-w-xl mx-auto card">
      <form onSubmit={handleSubmit}>
        <div className="card-body">
          <div className="flex items-center space-x-3 mb-6">
            <div className="w-12 h-12 rounded-full bg-primary-light text-primary-dark flex items-center justify-center">
              <UserCheck size={24} />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Candidate Registration</h2>
              <p className="text-sm text-gray-500">Apply to run in the student election.</p>
            </div>
          </div>
          
          {error && <Message type="error">{error}</Message>}
          {success && <Message type="success">{success}</Message>}
          
          <div className="space-y-4 mt-4">
            <FormGroup label="Full Name" htmlFor="name">
              <input
                type="text"
                id="name"
                name="name"
                className="form-input"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </FormGroup>
            <FormGroup label="Student Email" htmlFor="email">
              <input
                type="email"
                id="email"
                name="email"
                className="form-input"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </FormGroup>
            <FormGroup label="Position" htmlFor="position">
              <select
                id="position"
                name="position"
                className="form-select"
                value={formData.position}
                onChange={handleChange}
                required
              >
                <option value="" disabled>Select a position</option>
                <option value="President">President</option>
                <option value="Vice President">Vice President</option>
                <option value="Treasurer">Treasurer</option>
                <option value="Secretary">Secretary</option>
              </select>
            </FormGroup>
            <FormGroup label="Manifesto (Your Goals)" htmlFor="manifesto">
              <textarea
                id="manifesto"
                name="manifesto"
                className="form-textarea"
                rows="4"
                value={formData.manifesto}
                onChange={handleChange}
                required
              />
            </FormGroup>
          </div>
        </div>
        <div className="card-footer">
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? (
              <span className="flex items-center justify-center">
                <Loader2 className="animate-spin mr-2" size={18} /> Submitting...
              </span>
            ) : 'Submit Application'}
          </button>
        </div>
      </form>
    </div>
  );
}

function LoginPage({ role, onLogin, error }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    await onLogin(email, password, role);
    setLoading(false);
  };
  
  const isAdmin = role === 'Admin';
  const icon = isAdmin ? <Users size={24} /> : <Shield size={24} />;
  const color = isAdmin ? 'text-admin-dark bg-admin-light' : 'text-official-dark bg-official-light';
  const btnClass = isAdmin ? 'btn-admin' : 'btn-official';

  return (
    <div className="max-w-md mx-auto card mt-12">
      <form onSubmit={handleSubmit}>
        <div className="card-body">
          <div className="flex items-center space-x-3 mb-6">
            <div className={`w-12 h-12 rounded-full ${color} flex items-center justify-center`}>
              {icon}
            </div>
            <div>
              <h2 className="text-xl font-semibold">{role} Login</h2>
              <p className="text-sm text-gray-500">Access your {role.toLowerCase()} dashboard.</p>
            </div>
          </div>
          
          {error && <Message type="error">{error}</Message>}
          
          <div className="space-y-4 mt-4">
            <FormGroup label="Email" htmlFor="email">
              <input
                type="email"
                id="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </FormGroup>
            <FormGroup label="Password" htmlFor="password">
              <input
                type="password"
                id="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormGroup>
          </div>
        </div>
        <div className="card-footer">
          <button type="submit" className={`btn ${btnClass} w-full`} disabled={loading}>
            {loading ? (
              <span className="flex items-center justify-center">
                <Loader2 className="animate-spin mr-2" size={18} /> Logging in...
              </span>
            ) : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}

// Reusable Form Group
const FormGroup = ({ label, htmlFor, children }) => (
  <div className="form-group">
    <label htmlFor={htmlFor} className="form-label">
      {label}
    </label>
    {children}
  </div>
);


// --- Announcement Box Component ---
function AnnouncementBox({ announcements }) {
  return (
    <div className="card sticky top-20">
      <div className="card-header">
        <div className="flex items-center space-x-2 text-primary-dark">
          <Megaphone size={20} />
          <h3 className="text-lg font-semibold">Announcements</h3>
        </div>
      </div>
      <div className="card-body p-0">
        <div className="space-y-4 max-h-96 overflow-y-auto">
          {announcements.length === 0 ? (
            <p className="text-sm text-gray-500 p-5">No announcements at this time.</p>
          ) : (
            announcements.map((ann, index) => (
              <div key={ann.id} className={`p-5 ${index < announcements.length - 1 ? 'border-b border-gray-100' : ''}`}>
                <h4 className="font-semibold">{ann.title}</h4>
                <p className="text-sm text-gray-600 mt-1">{ann.content}</p>
                <span className="text-xs text-gray-400 mt-2 block">
                  {new Date(ann.createdAt?.toDate()).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// --- Admin Components ---
function AdminLayout({ page, setPage, handleLogout, userEmail, candidates, voters, booths, announcements }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleNavClick = (pageName) => {
    setPage(pageName);
    setIsSidebarOpen(false); // Close sidebar on nav item click
  };
  
  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar Backdrop (Mobile) */}
      <div 
        className={`fixed inset-0 bg-black bg-opacity-30 z-30 lg:hidden ${isSidebarOpen ? 'block' : 'hidden'}`}
        onClick={() => setIsSidebarOpen(false)}
      ></div>
      
      <Sidebar 
        page={page} 
        onNavClick={handleNavClick} 
        handleLogout={handleLogout} 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <AdminHeader 
          page={page} 
          userEmail={userEmail} 
          onToggleSidebar={() => setIsSidebarOpen(prev => !prev)}
        />
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-100 p-4 md:p-6">
          {page === 'dashboard' && <AdminDashboard candidates={candidates} voters={voters} />}
          {page === 'voters' && <VoterManagement voters={voters} />}
          {page === 'candidates' && <CandidateManagement candidates={candidates} />}
          {page === 'booths' && <BoothManagement booths={booths} />}
          {page === 'announcements' && <AnnouncementManagement announcements={announcements} />}
        </main>
      </div>
    </div>
  );
}

function Sidebar({ page, onNavClick, handleLogout, isOpen, onClose }) {
  const NavLink = ({ to, icon: Icon, children }) => (
    <a
      href="#"
      onClick={(e) => {
        e.preventDefault();
        onNavClick(to);
      }}
      className={`
        flex items-center space-x-3 px-4 py-3 rounded-lg text-gray-700
        transition-colors duration-150
        ${page === to 
          ? 'bg-admin-DEFAULT text-white font-medium shadow-lg' 
          : 'hover:bg-admin-light hover:text-admin-dark'
        }
      `}
    >
      <Icon size={20} />
      <span className="text-sm">{children}</span>
    </a>
  );

  return (
    <aside className={`
      fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white shadow-2xl
      transform ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      lg:translate-x-0 transition-transform duration-300 ease-in-out
      flex flex-col
    `}>
      <div className="flex items-center justify-between p-4 border-b border-gray-200 h-16">
        <div className="flex items-center space-x-2 text-admin-DEFAULT">
          <LifeBuoy size={30} />
          <h1 className="text-lg font-bold">Election Admin</h1>
        </div>
        <button className="lg:hidden text-gray-500 hover:text-gray-800" onClick={onClose}>
          <X size={24} />
        </button>
      </div>
      
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
        <NavLink to="dashboard" icon={LayoutDashboard}>Dashboard</NavLink>
        <NavLink to="voters" icon={Users}>Voter Management</NavLink>
        <NavLink to="candidates" icon={UserCheck}>Candidate Mgmt</NavLink>
        <NavLink to="booths" icon={Building}>Booth Stations</NavLink>
        <NavLink to="announcements" icon={Megaphone}>Announcements</NavLink>
      </nav>
      
      <div className="p-4 border-t border-gray-200">
        <button 
          onClick={handleLogout} 
          className="btn btn-secondary w-full"
        >
          <LogOut size={18} />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
}

function AdminHeader({ page, userEmail, onToggleSidebar }) {
  const pageTitles = {
    dashboard: 'Dashboard',
    voters: 'Voter Management',
    candidates: 'Candidate Management',
    booths: 'Booth Stations',
    announcements: 'Announcements',
  };
  
  const pageIcons = {
    dashboard: <LayoutDashboard size={24} />,
    voters: <Users size={24} />,
    candidates: <UserCheck size={24} />,
    booths: <Building size={24} />,
    announcements: <Megaphone size={24} />,
  }

  return (
    <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
      <div className="flex items-center justify-between h-16 px-4 md:px-6">
        <div className="flex items-center space-x-3">
          <button className="lg:hidden text-gray-600 hover:text-gray-900" onClick={onToggleSidebar}>
            <Menu size={24} />
          </button>
          <div className="flex items-center space-x-2 text-gray-800">
            {pageIcons[page] || <LayoutDashboard size={24} />}
            <h2 className="text-xl font-semibold">{pageTitles[page] || 'Dashboard'}</h2>
          </div>
        </div>
        <div className="text-sm text-gray-600 hidden sm:block">
          {userEmail}
        </div>
      </div>
    </header>
  );
}

// --- Admin Pages ---

function AdminDashboard({ candidates, voters }) {
  // Memoize calculations
  const stats = useMemo(() => {
    const totalVotes = candidates.reduce((acc, c) => acc + c.votes, 0);
    const approvedCandidates = candidates.filter(c => c.status === 'Approved');
    const pendingCandidates = candidates.filter(c => c.status === 'Pending');
    
    return {
      totalVoters: voters.length,
      totalCandidates: candidates.length,
      pendingCandidates: pendingCandidates.length,
      totalVotes,
    };
  }, [candidates, voters]);
  
  const positionData = useMemo(() => {
    const data = {};
    candidates
      .filter(c => c.status === 'Approved')
      .forEach(c => {
        if (!data[c.position]) {
          data[c.position] = [];
        }
        data[c.position].push(c);
      });
    return data;
  }, [candidates]);
  
  const turnoutData = useMemo(() => {
    const voted = voters.filter(v => v.hasVoted).length;
    const notVoted = voters.length - voted;
    return [
      { name: 'Voted', value: voted },
      { name: 'Not Voted', value: notVoted }
    ];
  }, [voters]);

  const PIE_COLORS = ['#10b981', '#e5e7eb']; // Green, Gray
  const totalVoters = voters.length;
  const votedCount = turnoutData[0].value;
  const turnoutPercentage = totalVoters > 0 ? ((votedCount / totalVoters) * 100).toFixed(1) : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Total Voters" 
          value={stats.totalVoters} 
          icon={<Users size={24} />} 
          color="admin" 
        />
        <StatCard 
          title="Total Candidates" 
          value={stats.totalCandidates} 
          icon={<UserCheck size={24} />} 
          color="primary" 
        />
        <StatCard 
          title="Pending Candidates" 
          value={stats.pendingCandidates} 
          icon={<Megaphone size={24} />} 
          color="secondary" 
        />
        <StatCard 
          title="Total Votes Cast" 
          value={stats.totalVotes} 
          icon={<Vote size={24} />} 
          color="official" 
        />
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">Votes by Position</h3>
          </div>
          <div className="card-body">
            {Object.keys(positionData).length > 0 ? (
              <div className="space-y-6">
                {Object.entries(positionData).map(([position, data]) => (
                  <div key={position}>
                    <h4 className="font-medium text-gray-700">{position}</h4>
                    <ResponsiveContainer width="100%" height={250} className="mt-2">
                      <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="votes" fill="#6366f1" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-gray-500">No approved candidates to show results for.</p>
              </div>
            )}
          </div>
        </div>
        
        <div className="card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">Voter Turnout</h3>
          </div>
          <div className="card-body">
            {totalVoters > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={turnoutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={80}
                    outerRadius={110}
                    fill="#8884d8"
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {turnoutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                    <Label 
                      value={`${turnoutPercentage}%`} 
                      position="center" 
                      className="fill-gray-800 text-3xl font-bold"
                    />
                    <Label 
                      value="Turnout" 
                      position="center" 
                      dy={30} 
                      className="fill-gray-500 text-sm"
                    />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center py-12">
                <p className="text-gray-500">No voters have been added yet.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color }) {
  const colors = {
    admin: 'bg-admin-light text-admin-dark',
    primary: 'bg-primary-light text-primary-dark',
    secondary: 'bg-secondary-light text-secondary-dark',
    official: 'bg-official-light text-official-dark',
  }
  return (
    <div className="bg-white shadow-xl rounded-xl p-5 flex items-center space-x-4">
      <div className={`flex-shrink-0 w-14 h-14 rounded-full flex items-center justify-center ${colors[color] || colors.admin}`}>
        {icon}
      </div>
      <div>
        <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider">{title}</h4>
        <p className="text-3xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}

function VoterManagement({ voters }) {
  const [filter, setFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [newVoter, setNewVoter] = useState({ studentId: '', name: '', department: '' });
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleAddVoter = async (e) => {
    e.preventDefault();
    if (!newVoter.studentId || !newVoter.name || !newVoter.department) {
      setError("Please fill out all fields.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await addDoc(votersCollection, {
        ...newVoter,
        hasVoted: false,
        createdAt: Timestamp.now()
      });
      setNewVoter({ studentId: '', name: '', department: '' });
      setShowModal(false);
    } catch (err) {
      console.error("Error adding voter:", err);
      setError("Failed to add voter. Student ID might already exist.");
    }
    setLoading(false);
  };
  
  const handleDeleteVoter = async (id) => {
    if (window.confirm("Are you sure you want to delete this voter?")) {
      try {
        await deleteDoc(doc(votersCollection, id));
      } catch (err) {
        console.error("Error deleting voter:", err);
        alert("Failed to delete voter.");
      }
    }
  };

  const filteredVoters = useMemo(() => {
    return voters
      .filter(voter => {
        if (filter === 'Voted') return voter.hasVoted;
        if (filter === 'Not Voted') return !voter.hasVoted;
        return true;
      })
      .filter(voter => 
        voter.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        voter.studentId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        voter.department.toLowerCase().includes(searchTerm.toLowerCase())
      );
  }, [voters, filter, searchTerm]);

  return (
    <div className="card">
      <div className="card-header md:flex md:items-center md:justify-between">
        <div className="flex-1 min-w-0 mb-4 md:mb-0">
          <div className="flex border border-gray-300 rounded-lg shadow-sm w-full md:w-auto overflow-hidden">
            {['All', 'Voted', 'Not Voted'].map(f => (
              <button 
                key={f}
                className={`
                  px-4 py-2 text-sm font-medium
                  ${filter === f 
                    ? 'bg-admin-DEFAULT text-white z-10' 
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                  }
                  border-r border-gray-300 last:border-r-0
                `}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <input
            type="text"
            placeholder="Search voters..."
            className="form-input"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button className="btn btn-admin" onClick={() => setShowModal(true)}>
            <Plus size={18} />
            <span className="hidden sm:inline">Add Voter</span>
          </button>
        </div>
      </div>
      
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead>
            <tr>
              <th className="table-header">Student ID</th>
              <th className="table-header">Name</th>
              <th className="table-header">Department</th>
              <th className="table-header">Status</th>
              <th className="table-header text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredVoters.length > 0 ? (
              filteredVoters.map(voter => (
                <tr key={voter.id} className="hover:bg-gray-50">
                  <td className="table-cell font-medium text-gray-900">{voter.studentId}</td>
                  <td className="table-cell">{voter.name}</td>
                  <td className="table-cell">{voter.department}</td>
                  <td className="table-cell">
                    <span className={`status-badge ${voter.hasVoted ? 'status-badge-green' : 'status-badge-gray'}`}>
                      {voter.hasVoted ? 'Voted' : 'Not Voted'}
                    </span>
                  </td>
                  <td className="table-cell text-right">
                    <button 
                      className="btn-icon btn-danger"
                      onClick={() => handleDeleteVoter(voter.id)}
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="text-center py-12 text-gray-500">
                  No voters found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      
      {showModal && (
        <Modal title="Add New Voter" onClose={() => setShowModal(false)}>
          <form onSubmit={handleAddVoter}>
            {error && <Message type="error">{error}</Message>}
            <div className="space-y-4">
              <FormGroup label="Student ID" htmlFor="studentId">
                <input
                  type="text"
                  id="studentId"
                  className="form-input"
                  value={newVoter.studentId}
                  onChange={(e) => setNewVoter({...newVoter, studentId: e.target.value})}
                  required
                />
              </FormGroup>
              <FormGroup label="Full Name" htmlFor="name">
                <input
                  type="text"
                  id="name"
                  className="form-input"
                  value={newVoter.name}
                  onChange={(e) => setNewVoter({...newVoter, name: e.target.value})}
                  required
                />
              </FormGroup>
              <FormGroup label="Department" htmlFor="department">
                <input
                  type="text"
                  id="department"
                  className="form-input"
                  value={newVoter.department}
                  onChange={(e) => setNewVoter({...newVoter, department: e.target.value})}
                  required
                />
              </FormGroup>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-admin" disabled={loading}>
                {loading ? 'Adding...' : 'Add Voter'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function CandidateManagement({ candidates }) {
  const [filter, setFilter] = useState('All');
  const [viewCandidate, setViewCandidate] = useState(null);

  const handleUpdateStatus = async (id, status) => {
    try {
      const candidateRef = doc(candidatesCollection, id);
      await updateDoc(candidateRef, { status: status });
    } catch (err) {
      console.error("Error updating status:", err);
      alert("Failed to update status.");
    }
  };
  
  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this candidate application?")) {
      try {
        await deleteDoc(doc(candidatesCollection, id));
      } catch (err) {
        console.error("Error deleting candidate:", err);
        alert("Failed to delete candidate.");
      }
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    const approved = candidates.filter(c => c.status === 'Approved');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text("Approved Candidate List", 105, 20, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 105, 26, { align: 'center' });
    
    const tableData = approved.map(c => [
      c.name,
      c.email,
      c.position,
      c.votes.toString()
    ]);

    doc.autoTable({
      startY: 35,
      head: [['Name', 'Email', 'Position', 'Votes']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [99, 102, 241] } // Tailwind's admin-DEFAULT
    });

    doc.save('approved_candidates.pdf');
  };

  const filteredCandidates = useMemo(() => {
    if (filter === 'All') return candidates;
    return candidates.filter(c => c.status === filter);
  }, [candidates, filter]);

  return (
    <div className="card">
      <div className="card-header md:flex md:items-center md:justify-between">
        <div className="flex-1 min-w-0 mb-4 md:mb-0">
          <div className="flex border border-gray-300 rounded-lg shadow-sm w-full md:w-auto overflow-hidden">
            {['All', 'Pending', 'Approved', 'Rejected'].map(f => (
              <button 
                key={f}
                className={`
                  px-4 py-2 text-sm font-medium
                  ${filter === f 
                    ? 'bg-admin-DEFAULT text-white z-10' 
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                  }
                  border-r border-gray-300 last:border-r-0
                `}
                onClick={() => setFilter(f)}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
        <button className="btn btn-admin" onClick={handleDownloadPdf}>
          <Download size={18} />
          <span className="hidden sm:inline">Download PDF</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead>
            <tr>
              <th className="table-header">Name</th>
              <th className="table-header">Position</th>
              <th className="table-header">Status</th>
              <th className="table-header">Votes</th>
              <th className="table-header text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredCandidates.length > 0 ? (
              filteredCandidates.map(c => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="table-cell font-medium text-gray-900">{c.name}</td>
                  <td className="table-cell">{c.position}</td>
                  <td className="table-cell">
                    <span className={`
                      status-badge 
                      ${c.status === 'Approved' ? 'status-badge-green' : c.status === 'Pending' ? 'status-badge-yellow' : 'status-badge-red'}
                    `}>
                      {c.status}
                    </span>
                  </td>
                  <td className="table-cell font-medium">{c.votes}</td>
                  <td className="table-cell text-right space-x-2">
                    <button 
                      className="btn-icon btn-secondary"
                      onClick={() => setViewCandidate(c)}
                    >
                      <FileText size={18} />
                    </button>
                    {c.status === 'Pending' && (
                      <>
                        <button 
                          className="btn-icon btn-success"
                          onClick={() => handleUpdateStatus(c.id, 'Approved')}
                        >
                          <Check size={18} />
                        </button>
                        <button 
                          className="btn-icon btn-danger"
                          onClick={() => handleUpdateStatus(c.id, 'Rejected')}
                        >
                          <XCircle size={18} />
                        </button>
                      </>
                    )}
                    {c.status !== 'Pending' && (
                       <button 
                          className="btn-icon btn-danger"
                          onClick={() => handleDelete(c.id)}
                        >
                          <Trash2 size={18} />
                        </button>
                    )}
                  </td>
                </tr>
              ))
            ) : (
               <tr>
                <td colSpan="5" className="text-center py-12 text-gray-500">
                  No candidates found for this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      
      {viewCandidate && (
        <Modal title="View Candidate" onClose={() => setViewCandidate(null)}>
          <div className="space-y-3">
            <div>
              <strong className="text-sm font-medium text-gray-600">Name:</strong>
              <p className="text-gray-900">{viewCandidate.name}</p>
            </div>
            <div>
              <strong className="text-sm font-medium text-gray-600">Email:</strong>
              <p className="text-gray-900">{viewCandidate.email}</p>
            </div>
            <div>
              <strong className="text-sm font-medium text-gray-600">Position:</strong>
              <p className="text-gray-900">{viewCandidate.position}</p>
            </div>
            <div>
              <strong className="text-sm font-medium text-gray-600">Manifesto:</strong>
              <p className="text-gray-800 bg-gray-50 p-3 rounded-md whitespace-pre-wrap">{viewCandidate.manifesto}</p>
            </div>
          </div>
          <div className="flex justify-end space-x-3 mt-6">
            {viewCandidate.status === 'Pending' && (
              <>
                <button 
                  className="btn btn-danger" 
                  onClick={() => {
                    handleUpdateStatus(viewCandidate.id, 'Rejected');
                    setViewCandidate(null);
                  }}
                >
                  <XCircle size={18} /> Reject
                </button>
                <button 
                  className="btn btn-success" 
                  onClick={() => {
                    handleUpdateStatus(viewCandidate.id, 'Approved');
                    setViewCandidate(null);
                  }}
                >
                  <Check size={18} /> Approve
                </button>
              </>
            )}
            <button 
              type="button" 
              className="btn btn-secondary" 
              onClick={() => setViewCandidate(null)}
            >
              Close
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function BoothManagement({ booths }) {
  const [showModal, setShowModal] = useState(false);
  const [newBoothName, setNewBoothName] = useState('');
  const [newBoothDepts, setNewBoothDepts] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleAddBooth = async (e) => {
    e.preventDefault();
    if (!newBoothName || !newBoothDepts) {
      setError("Please fill out all fields.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const departments = newBoothDepts.split(',').map(d => d.trim()).filter(d => d);
      await addDoc(boothsCollection, {
        name: newBoothName,
        departments: departments,
        createdAt: Timestamp.now()
      });
      setNewBoothName('');
      setNewBoothDepts('');
      setShowModal(false);
    } catch (err) {
      console.error("Error adding booth:", err);
      setError("Failed to add booth.");
    }
    setLoading(false);
  };
  
  const handleDeleteBooth = async (id) => {
    if (window.confirm("Are you sure you want to delete this booth?")) {
      try {
        await deleteDoc(doc(boothsCollection, id));
      } catch (err) {
        console.error("Error deleting booth:", err);
        alert("Failed to delete booth.");
      }
    }
  };
  
  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text("Booth Station Allotments", 105, 20, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 105, 26, { align: 'center' });
    
    const tableData = booths.map(b => [
      b.name,
      b.departments.join(', ')
    ]);

    doc.autoTable({
      startY: 35,
      head: [['Booth Name', 'Assigned Departments']],
      body: tableData,
      theme: 'grid',
      headStyles: { fillColor: [99, 102, 241] } // Tailwind's admin-DEFAULT
    });

    doc.save('booth_allotments.pdf');
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-xl font-semibold">Booth Stations</h2>
        <div className="flex space-x-3">
          <button className="btn btn-secondary" onClick={handleDownloadPdf}>
            <Download size={18} />
            <span className="hidden sm:inline">Download PDF</span>
          </button>
          <button className="btn btn-admin" onClick={() => setShowModal(true)}>
            <Plus size={18} />
            <span className="hidden sm:inline">New Booth</span>
          </button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {booths.length > 0 ? (
          booths.map(booth => (
            <div key={booth.id} className="card">
              <div className="card-header flex justify-between items-center">
                <h4 className="text-lg font-semibold">{booth.name}</h4>
                <button 
                  className="btn-icon btn-danger"
                  onClick={() => handleDeleteBooth(booth.id)}
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <div className="card-body">
                {booth.departments.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {booth.departments.map(dept => (
                      <li key={dept} className="text-sm text-gray-700 bg-gray-100 px-3 py-1 rounded-full">{dept}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500">No departments assigned yet.</p>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="md:col-span-2 lg:col-span-3 card">
            <div className="card-body text-center p-12">
              <h3 className="text-xl font-semibold">No Booths Created</h3>
              <p className="text-gray-500 mt-2">Click "New Booth" to set up your first polling station.</p>
            </div>
          </div>
        )}
      </div>
      
      {showModal && (
        <Modal title="Create New Booth" onClose={() => setShowModal(false)}>
          <form onSubmit={handleAddBooth}>
            {error && <Message type="error">{error}</Message>}
            <div className="space-y-4">
              <FormGroup label="Booth Name" htmlFor="boothName">
                <input
                  type="text"
                  id="boothName"
                  className="form-input"
                  placeholder="e.g., Science Wing - B Block"
                  value={newBoothName}
                  onChange={(e) => setNewBoothName(e.target.value)}
                  required
                />
              </FormGroup>
              <FormGroup label="Departments (comma-separated)" htmlFor="boothDepts">
                <textarea
                  id="boothDepts"
                  className="form-textarea"
                  rows="3"
                  placeholder="e.g., Physics, Chemistry, Biology"
                  value={newBoothDepts}
                  onChange={(e) => setNewBoothDepts(e.target.value)}
                  required
                />
              </FormGroup>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-admin" disabled={loading}>
                {loading ? 'Creating...' : 'Create Booth'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function AnnouncementManagement({ announcements }) {
  const [showModal, setShowModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleAddAnnouncement = async (e) => {
    e.preventDefault();
    if (!newTitle || !newContent) {
      setError("Please fill out all fields.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await addDoc(announcementsCollection, {
        title: newTitle,
        content: newContent,
        createdAt: Timestamp.now()
      });
      setNewTitle('');
      setNewContent('');
      setShowModal(false);
    } catch (err) {
      console.error("Error adding announcement:", err);
      setError("Failed to add announcement.");
    }
    setLoading(false);
  };
  
  const handleDeleteAnnouncement = async (id) => {
    if (window.confirm("Are you sure you want to delete this announcement?")) {
      try {
        await deleteDoc(doc(announcementsCollection, id));
      } catch (err) {
        console.error("Error deleting announcement:", err);
        alert("Failed to delete announcement.");
      }
    }
  };

  return (
    <div className="card">
      <div className="card-header flex items-center justify-between">
        <h2 className="text-xl font-semibold">Post Announcements</h2>
        <button className="btn btn-admin" onClick={() => setShowModal(true)}>
          <Plus size={18} />
          <span className="hidden sm:inline">New Announcement</span>
        </button>
      </div>
      
      <div className="card-body space-y-4">
        {announcements.length > 0 ? (
          announcements.map(ann => (
            <div key={ann.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-center mb-2">
                <div>
                  <h4 className="font-semibold">{ann.title}</h4>
                  <span className="text-xs text-gray-500">
                    {new Date(ann.createdAt?.toDate()).toLocaleString()}
                  </span>
                </div>
                <button 
                  className="btn-icon btn-danger"
                  onClick={() => handleDeleteAnnouncement(ann.id)}
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <p className="text-sm text-gray-700">{ann.content}</p>
            </div>
          ))
        ) : (
          <div className="text-center py-12">
            <h3 className="text-lg font-semibold">No Announcements Posted</h3>
            <p className="text-gray-500 mt-2">Click "New Announcement" to post an update.</p>
          </div>
        )}
      </div>
      
      {showModal && (
        <Modal title="Create New Announcement" onClose={() => setShowModal(false)}>
          <form onSubmit={handleAddAnnouncement}>
            {error && <Message type="error">{error}</Message>}
            <div className="space-y-4">
              <FormGroup label="Title" htmlFor="annTitle">
                <input
                  type="text"
                  id="annTitle"
                  className="form-input"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </FormGroup>
              <FormGroup label="Content" htmlFor="annContent">
                <textarea
                  id="annContent"
                  className="form-textarea"
                  rows="4"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  required
                />
              </FormGroup>
            </div>
            <div className="flex justify-end space-x-3 mt-6">
              <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-admin" disabled={loading}>
                {loading ? 'Posting...' : 'Post Announcement'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// --- Official's Dashboard ---
function OfficialDashboard({ handleLogout, userEmail, candidates }) {
  const approvedCandidates = candidates.filter(c => c.status === 'Approved');
  
  const [voteInputs, setVoteInputs] = useState({});

  useEffect(() => {
    const initialInputs = {};
    approvedCandidates.forEach(c => {
      initialInputs[c.id] = c.votes;
    });
    setVoteInputs(initialInputs);
  }, [candidates]); 

  const handleVoteChange = (id, value) => {
    const numValue = parseInt(value, 10);
    if (!isNaN(numValue) && numValue >= 0) {
      setVoteInputs(prev => ({ ...prev, [id]: numValue }));
    } else if (value === '') {
      setVoteInputs(prev => ({ ...prev, [id]: 0 }));
    }
  };

  const handleVoteSubmit = async (id) => {
    const newVoteCount = voteInputs[id];
    const candidate = approvedCandidates.find(c => c.id === id);
    
    if (newVoteCount < candidate.votes) {
      alert("Error: You cannot reduce the vote count.");
      setVoteInputs(prev => ({ ...prev, [id]: candidate.votes })); 
      return;
    }
    
    if (newVoteCount === candidate.votes) {
      alert("No changes to submit.");
      return;
    }

    try {
      const candidateRef = doc(candidatesCollection, id);
      await updateDoc(candidateRef, { votes: newVoteCount });
      alert("Vote count updated successfully!");
    } catch (err) {
      console.error("Error updating votes:", err);
      alert("Failed to update votes. Please check permissions.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow-md">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <h2 className="flex items-center space-x-2 text-xl font-semibold text-official-dark">
              <Shield size={24} />
              <span>Vote Counting Dashboard</span>
            </h2>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600 hidden sm:block">{userEmail}</span>
              <button onClick={handleLogout} className="btn btn-secondary">
                <LogOut size={18} />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>
      
      <div className="container mx-auto p-4 md:p-6">
        <div className="max-w-3xl mx-auto card">
          <div className="card-header">
            <h3 className="text-lg font-semibold">Update Candidate Votes</h3>
          </div>
          <div className="card-body space-y-4">
            {approvedCandidates.length > 0 ? (
              approvedCandidates.map(c => (
                <div key={c.id} className="bg-gray-50 p-4 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-lg font-medium">{c.name}</h4>
                    <p className="text-sm text-gray-500">{c.position}</p>
                  </div>
                  <div className="flex items-center space-x-2 mt-3 sm:mt-0">
                    <input
                      type="number"
                      className="form-input w-24"
                      value={voteInputs[c.id] || 0}
                      onChange={(e) => handleVoteChange(c.id, e.target.value)}
                      min="0"
                    />
                    <button 
                      className="btn btn-official"
                      onClick={() => handleVoteSubmit(c.id)}
                    >
                      <Send size={18} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-500">No approved candidates to show.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


// --- Reusable UI Components ---
function Modal({ title, children, onClose }) {
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div 
        className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col" 
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center p-5 border-b border-gray-200">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800">
            <X size={24} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

function Message({ type, children }) {
  const base = "p-4 rounded-lg border text-sm";
  const styles = {
    error: "bg-red-50 border-red-300 text-red-700",
    success: "bg-green-50 border-green-300 text-green-700",
  };
  return (
    <div className={`${base} ${styles[type] || styles.success}`}>
      {children}
    </div>
  );
}

