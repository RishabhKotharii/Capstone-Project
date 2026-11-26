import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { signedOut } from '../features/auth/authSlice.js';
import { Shell } from '../components/layout/Shell.jsx';
import { AuthPage } from '../features/auth/AuthPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { ProfileWizard } from '../features/profile/ProfileWizard.jsx';
import { JdLibraryPage } from '../features/jd/JdLibraryPage.jsx';
import { ResumePage } from '../features/resume/ResumePage.jsx';
import { InterviewPage } from '../features/interview/InterviewPage.jsx';
import { QuizPage } from '../features/quiz/QuizPage.jsx';
import { RoadmapPage } from '../features/roadmap/RoadmapPage.jsx';
import { RoleFitPage } from '../features/rolefit/RoleFitPage.jsx';
import { ProjectsPage } from '../features/projects/ProjectsPage.jsx';
function Guard() {
  const token = useSelector((s) => s.auth.token);
  return token ? (
    <Shell>
      <Outlet />
    </Shell>
  ) : (
    <Navigate to="/login" replace />
  );
}
export default function App() {
  const dispatch = useDispatch();
  useEffect(() => {
    const logout = () => dispatch(signedOut());
    window.addEventListener('careerforge:logout', logout);
    return () => window.removeEventListener('careerforge:logout', logout);
  }, [dispatch]);
  return (
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/register" element={<AuthPage register />} />
      <Route element={<Guard />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/profile" element={<ProfileWizard />} />
        <Route path="/jds" element={<JdLibraryPage />} />
        <Route path="/resume" element={<ResumePage />} />
        <Route path="/interview" element={<InterviewPage />} />
        <Route path="/quiz" element={<QuizPage />} />
        <Route path="/roadmap" element={<RoadmapPage />} />
        <Route path="/rolefit" element={<RoleFitPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
