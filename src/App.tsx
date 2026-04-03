import React, { useState, useEffect, useRef } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, Link } from "react-router-dom";
import { onAuthStateChanged, User } from "firebase/auth";
import { collection, query, where, orderBy, onSnapshot } from "firebase/firestore";
import { auth, db, loginWithGoogle, logout as firebaseLogout } from "./firebase";
import { LogIn, LogOut, Plus, FileText, CheckCircle, XCircle, Clock, Filter, LayoutDashboard, ChevronRight, Upload, User as UserIcon, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";
import { cn } from "./lib/utils";

// --- Types ---
interface Complaint {
  id: string;
  student_name: string;
  student_email: string;
  student_photo: string;
  student_uid: string;
  department: string;
  title: string;
  description: string;
  attachment_url: string | null;
  attachment_type: string | null;
  status: "pending" | "resolved" | "rejected";
  is_anonymous: boolean;
  admin_remark: string | null;
  created_at: any;
  resolved_at: any;
}

// --- Components ---

const Navbar = ({ user, onLogout }: { user: User | null, onLogout: () => void }) => (
  <nav className="glass sticky top-0 z-50 px-6 py-4 flex justify-between items-center">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
        <ShieldCheck className="text-white w-6 h-6" />
      </div>
      <div>
        <h1 className="font-bold text-lg leading-tight tracking-tight">CCMS</h1>
        <p className="text-[10px] text-white/50 uppercase tracking-widest font-semibold">College Portal</p>
      </div>
    </div>
    <div className="flex items-center gap-4">
      {user && (
        <div className="flex items-center gap-3 px-3 py-1.5 bg-white/5 rounded-full border border-white/10">
          <img src={user.photoURL || ""} alt={user.displayName || ""} className="w-8 h-8 rounded-full border border-white/20" />
          <div className="hidden sm:block">
            <p className="text-xs font-semibold">{user.displayName}</p>
            <p className="text-[10px] text-white/50">{user.email}</p>
          </div>
        </div>
      )}
      <button onClick={onLogout} className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white">
        <LogOut className="w-5 h-5" />
      </button>
    </div>
  </nav>
);

const StatusBadge = ({ status }: { status: Complaint["status"] }) => {
  const styles = {
    pending: "badge-pending",
    resolved: "badge-resolved",
    rejected: "badge-rejected",
  };
  return <span className={cn("badge", styles[status])}>{status}</span>;
};

// --- Pages ---

const LandingPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate("/complaint");
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-background relative overflow-hidden">
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/20 blur-[120px] rounded-full" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-500/10 blur-[120px] rounded-full" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl w-full text-center space-y-8 z-10"
      >
        <div className="space-y-4">
          <div className="w-20 h-20 bg-primary/10 rounded-3xl flex items-center justify-center mx-auto border border-primary/20 shadow-2xl shadow-primary/10">
            <ShieldCheck className="text-primary w-10 h-10" />
          </div>
          <h1 className="text-5xl font-extrabold tracking-tighter sm:text-6xl">
            Your Voice <span className="text-primary">Matters.</span>
          </h1>
          <p className="text-white/60 text-lg max-w-md mx-auto leading-relaxed">
            A secure and transparent platform for students to voice their concerns and track resolution in real-time.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
          <button 
            onClick={handleLogin}
            disabled={loading}
            className="w-full sm:w-auto flex items-center justify-center gap-3 bg-white text-black font-bold py-4 px-8 rounded-2xl hover:bg-white/90 transition-all active:scale-95 disabled:opacity-50"
          >
            <LogIn className="w-5 h-5" />
            {loading ? "Connecting..." : "Login with Google"}
          </button>
          <Link 
            to="/admin/login"
            className="w-full sm:w-auto text-white/50 hover:text-white text-sm font-medium transition-colors py-4 px-8"
          >
            Admin Portal
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

const StudentDashboard = ({ user }: { user: User }) => {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    title: "",
    department: "Food & Canteen",
    description: "",
    is_anonymous: false,
  });

  useEffect(() => {
    const q = query(
      collection(db, "complaints"),
      where("student_uid", "==", user.uid),
      orderBy("created_at", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot: any) => {
      const data = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() } as Complaint));
      setComplaints(data);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.size > 10 * 1024 * 1024) {
        alert("File size exceeds 10MB limit.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFile(reader.result as string);
      };
      reader.readAsDataURL(selectedFile);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const complaintData = {
      student_name: user.displayName,
      student_email: user.email,
      student_photo: user.photoURL,
      student_uid: user.uid,
      ...formData,
    };

    try {
      const response = await fetch("/api/complaint/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaint: complaintData, file }),
      });

      if (response.ok) {
        setFormData({ title: "", department: "Food & Canteen", description: "", is_anonymous: false });
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    } catch (error) {
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <Navbar user={user} onLogout={firebaseLogout} />
      
      <div className="max-w-5xl mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight">Submit Complaint</h2>
            <p className="text-white/50 text-sm">Tell us what's on your mind.</p>
          </div>

          <form onSubmit={handleSubmit} className="glass p-6 rounded-3xl space-y-5">
            <div className="space-y-2">
              <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Department</label>
              <select 
                value={formData.department}
                onChange={e => setFormData({ ...formData, department: e.target.value })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
              >
                {["Food & Canteen", "Academics", "Surroundings & Campus", "Faculty", "Health & Medical", "Transport"].map(dept => (
                  <option key={dept} value={dept} className="bg-card">{dept}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Title</label>
              <input 
                required
                type="text"
                placeholder="Brief summary of the issue"
                value={formData.title}
                onChange={e => setFormData({ ...formData, title: e.target.value })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Description</label>
              <textarea 
                required
                rows={4}
                placeholder="Provide detailed information..."
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors resize-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Attachment (Optional)</label>
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-white/10 rounded-2xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-all group"
              >
                <Upload className="w-6 h-6 text-white/20 group-hover:text-primary transition-colors" />
                <p className="text-xs text-white/40 group-hover:text-white/60">
                  {file ? "File selected" : "Click to upload Image or PDF"}
                </p>
                <input 
                  type="file" 
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*,.pdf"
                  className="hidden"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 py-2">
              <input 
                type="checkbox"
                id="anonymous"
                checked={formData.is_anonymous}
                onChange={e => setFormData({ ...formData, is_anonymous: e.target.checked })}
                className="w-4 h-4 rounded border-white/10 bg-white/5 text-primary focus:ring-primary"
              />
              <label htmlFor="anonymous" className="text-sm text-white/60 cursor-pointer">Submit Anonymously</label>
            </div>

            <button 
              type="submit"
              disabled={submitting}
              className="w-full btn-primary py-4 rounded-2xl flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : <><Plus className="w-5 h-5" /> Submit Complaint</>}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="flex justify-between items-end">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-tight">Your Complaints</h2>
              <p className="text-white/50 text-sm">Track the status of your submissions.</p>
            </div>
          </div>

          <div className="space-y-4">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                <p className="text-sm text-white/40">Loading your complaints...</p>
              </div>
            ) : complaints.length === 0 ? (
              <div className="glass rounded-3xl p-12 text-center space-y-4">
                <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mx-auto">
                  <FileText className="w-8 h-8 text-white/20" />
                </div>
                <div className="space-y-1">
                  <p className="font-bold">No complaints yet</p>
                  <p className="text-sm text-white/40">Your submitted complaints will appear here.</p>
                </div>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {complaints.map((c) => (
                  <motion.div 
                    key={c.id}
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="glass p-6 rounded-3xl space-y-4 group hover:border-white/20 transition-all"
                  >
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-primary uppercase tracking-widest">{c.department}</span>
                          <span className="text-white/20">•</span>
                          <span className="text-[10px] text-white/40">{format(new Date(c.created_at), "MMM d, yyyy")}</span>
                        </div>
                        <h3 className="font-bold text-lg leading-tight">{c.title}</h3>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    
                    <p className="text-sm text-white/60 line-clamp-2">{c.description}</p>

                    {(c.attachment_url || c.admin_remark) && (
                      <div className="pt-4 border-t border-white/5 flex flex-col gap-3">
                        {c.attachment_url && (
                          <a 
                            href={c.attachment_url} 
                            target="_blank" 
                            rel="noreferrer"
                            className="text-xs text-primary hover:underline flex items-center gap-1.5"
                          >
                            <Upload className="w-3 h-3" /> View Attachment
                          </a>
                        )}
                        {c.admin_remark && (
                          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                            <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-1">Admin Remark</p>
                            <p className="text-xs text-white/70 italic">"{c.admin_remark}"</p>
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const AdminLogin = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({ userId: "", password: "" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await response.json();
      if (data.success) {
        navigate("/admin");
      } else {
        setError(data.message);
      }
    } catch (err) {
      setError("Connection error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-md w-full glass p-10 rounded-3xl space-y-8 z-10"
      >
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-primary/20">
            <ShieldCheck className="text-primary w-8 h-8" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Admin Access</h1>
          <p className="text-white/50 text-sm">Authorized personnel only.</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="space-y-2">
            <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Admin ID</label>
            <input 
              required
              type="text"
              value={formData.userId}
              onChange={e => setFormData({ ...formData, userId: e.target.value })}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Password</label>
            <input 
              required
              type="password"
              value={formData.password}
              onChange={e => setFormData({ ...formData, password: e.target.value })}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          {error && <p className="text-xs text-red-400 text-center font-medium">{error}</p>}

          <button 
            type="submit"
            disabled={loading}
            className="w-full btn-primary py-4 rounded-2xl font-bold disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Login to Dashboard"}
          </button>
        </form>

        <Link to="/" className="block text-center text-xs text-white/30 hover:text-white transition-colors">
          Back to Student Portal
        </Link>
      </motion.div>
    </div>
  );
};

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, resolved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ department: "", status: "" });
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [remark, setRemark] = useState("");
  const [updating, setUpdating] = useState(false);

  const fetchData = async () => {
    try {
      const queryParams = new URLSearchParams(filters);
      const [complaintsRes, statsRes] = await Promise.all([
        fetch(`/api/admin/complaints?${queryParams}`),
        fetch("/api/admin/stats")
      ]);

      const complaintsData = await complaintsRes.json();
      const statsData = await statsRes.json();

      if (complaintsData.success) setComplaints(complaintsData.complaints);
      if (statsData.success) setStats(statsData.stats);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filters]);

  const handleLogout = async () => {
    await fetch("/api/logout", { method: "POST" });
    navigate("/admin/login");
  };

  const handleAction = async (status: "resolved" | "rejected") => {
    if (!selectedComplaint) return;
    setUpdating(true);
    try {
      const response = await fetch(`/api/admin/resolve/${selectedComplaint.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, remark }),
      });

      if (response.ok) {
        setSelectedComplaint(null);
        setRemark("");
        fetchData();
      }
    } catch (error) {
      console.error(error);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      <div className="w-72 glass border-r border-white/5 h-screen sticky top-0 hidden lg:flex flex-col p-8 space-y-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center">
            <ShieldCheck className="text-white w-6 h-6" />
          </div>
          <h1 className="font-bold text-xl tracking-tight">Admin</h1>
        </div>

        <nav className="flex-1 space-y-2">
          <button className="w-full flex items-center gap-3 px-4 py-3 bg-primary/10 text-primary rounded-xl font-bold text-sm">
            <LayoutDashboard className="w-5 h-5" /> Overview
          </button>
        </nav>

        <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-3 text-white/50 hover:text-white transition-colors text-sm font-bold">
          <LogOut className="w-5 h-5" /> Logout
        </button>
      </div>

      <div className="flex-1 min-h-screen p-6 lg:p-12 space-y-10 overflow-y-auto">
        <header className="flex justify-between items-center">
          <div className="space-y-1">
            <h2 className="text-3xl font-bold tracking-tight">Dashboard Overview</h2>
            <p className="text-white/50 text-sm">Manage and resolve student complaints.</p>
          </div>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {[
            { label: "Total", value: stats.total, icon: FileText, color: "text-white" },
            { label: "Pending", value: stats.pending, icon: Clock, color: "text-pending" },
            { label: "Resolved", value: stats.resolved, icon: CheckCircle, color: "text-resolved" },
            { label: "Rejected", value: stats.rejected, icon: XCircle, color: "text-rejected" },
          ].map((stat, i) => (
            <div key={i} className="glass p-6 rounded-3xl space-y-3">
              <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center bg-white/5", stat.color)}>
                <stat.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-white/30 uppercase tracking-widest">{stat.label}</p>
                <p className="text-3xl font-bold tracking-tighter">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-white/30" />
              <h3 className="font-bold text-sm uppercase tracking-widest text-white/40">Filters</h3>
            </div>
            <div className="flex gap-3 w-full sm:w-auto">
              <select 
                value={filters.department}
                onChange={e => setFilters({ ...filters, department: e.target.value })}
                className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-primary"
              >
                <option value="">All Departments</option>
                {["Food & Canteen", "Academics", "Surroundings & Campus", "Faculty", "Health & Medical", "Transport"].map(d => (
                  <option key={d} value={d} className="bg-card">{d}</option>
                ))}
              </select>
              <select 
                value={filters.status}
                onChange={e => setFilters({ ...filters, status: e.target.value })}
                className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-primary"
              >
                <option value="">All Status</option>
                {["pending", "resolved", "rejected"].map(s => (
                  <option key={s} value={s} className="bg-card capitalize">{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="glass rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-[10px] font-bold text-white/30 uppercase tracking-widest">
                    <th className="px-6 py-4">Student</th>
                    <th className="px-6 py-4">Department</th>
                    <th className="px-6 py-4">Complaint</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-20 text-center text-white/30 text-sm">Loading complaints...</td>
                    </tr>
                  ) : complaints.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-20 text-center text-white/30 text-sm">No complaints found.</td>
                    </tr>
                  ) : (
                    complaints.map((c) => (
                      <tr key={c.id} className="hover:bg-white/5 transition-colors group">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center overflow-hidden">
                              {c.is_anonymous ? <UserIcon className="w-4 h-4 text-white/40" /> : <img src={c.student_photo} className="w-full h-full object-cover" />}
                            </div>
                            <div>
                              <p className="text-sm font-bold">{c.is_anonymous ? "Anonymous" : c.student_name}</p>
                              <p className="text-[10px] text-white/40">{c.student_email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-[10px] font-bold text-primary uppercase tracking-widest">{c.department}</span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm font-medium line-clamp-1">{c.title}</p>
                        </td>
                        <td className="px-6 py-4">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-xs text-white/40">{format(new Date(c.created_at), "MMM d, yyyy")}</p>
                        </td>
                        <td className="px-6 py-4">
                          <button 
                            onClick={() => setSelectedComplaint(c)}
                            className="p-2 hover:bg-primary/20 rounded-lg text-primary transition-colors"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {selectedComplaint && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedComplaint(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="max-w-2xl w-full glass rounded-3xl p-8 z-10 space-y-6 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest">{selectedComplaint.department}</span>
                    <StatusBadge status={selectedComplaint.status} />
                  </div>
                  <h3 className="text-2xl font-bold tracking-tight">{selectedComplaint.title}</h3>
                </div>
                <button onClick={() => setSelectedComplaint(null)} className="p-2 hover:bg-white/10 rounded-full">
                  <XCircle className="w-6 h-6 text-white/30" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                  <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2">Description</p>
                  <p className="text-sm text-white/80 leading-relaxed">{selectedComplaint.description}</p>
                </div>

                {selectedComplaint.attachment_url && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Attachment</p>
                    {selectedComplaint.attachment_type === "pdf" ? (
                      <a 
                        href={selectedComplaint.attachment_url} 
                        target="_blank" 
                        rel="noreferrer"
                        className="flex items-center gap-3 p-4 bg-white/5 rounded-2xl border border-white/10 hover:bg-white/10 transition-colors"
                      >
                        <FileText className="w-6 h-6 text-primary" />
                        <span className="text-sm font-medium">View PDF Document</span>
                      </a>
                    ) : (
                      <div className="rounded-2xl overflow-hidden border border-white/10">
                        <img src={selectedComplaint.attachment_url} className="w-full h-auto max-h-60 object-cover" />
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                    <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-1">Student</p>
                    <p className="text-sm font-bold">{selectedComplaint.is_anonymous ? "Anonymous" : selectedComplaint.student_name}</p>
                    <p className="text-[10px] text-white/40">{selectedComplaint.student_email}</p>
                  </div>
                  <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                    <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-1">Submitted On</p>
                    <p className="text-sm font-bold">{format(new Date(selectedComplaint.created_at), "MMM d, yyyy")}</p>
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-white/5">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Admin Remark</label>
                    <textarea 
                      rows={3}
                      placeholder="Add a remark for the student..."
                      value={remark}
                      onChange={e => setRemark(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors resize-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <button 
                      onClick={() => handleAction("rejected")}
                      disabled={updating}
                      className="py-3 rounded-xl border border-rejected/30 text-rejected font-bold text-sm hover:bg-rejected/10 transition-all disabled:opacity-50"
                    >
                      Reject Complaint
                    </button>
                    <button 
                      onClick={() => handleAction("resolved")}
                      disabled={updating}
                      className="py-3 rounded-xl bg-resolved text-black font-bold text-sm hover:bg-resolved/90 transition-all disabled:opacity-50"
                    >
                      Mark Resolved
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <Router>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/complaint" /> : <LandingPage />} />
        <Route path="/complaint" element={user ? <StudentDashboard user={user} /> : <Navigate to="/" />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Router>
  );
}
