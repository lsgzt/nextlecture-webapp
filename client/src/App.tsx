import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Analytics } from "@vercel/analytics/react";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ScrollToTop } from "./components/ScrollToTop";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import SyllabusPage from "./pages/SyllabusPage";
import TimetableApp from "./pages/TimetableApp";
import PreviousPapersPage from "./pages/PreviousPapersPage";
import AttendancePage from "./pages/AttendancePage";
import DownloadPage from "./pages/DownloadPage";
import VacantRoomsPage from "./pages/VacantRoomsPage";
import CampusPage from "./pages/CampusPage";
import MarkAttendancePage from "./pages/MarkAttendancePage";
import FacultyMembersPage from "./pages/FacultyMembersPage";
import Learn from "./pages/Learn";
import AboutDeveloperPage from "./pages/AboutDeveloperPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsPage from "./pages/TermsPage";
import MorePage from "./pages/MorePage";
import ProfilePage from "./pages/ProfilePage";
import FriendsPage from "./pages/FriendsPage";
import FacultyBirthdaysPage from "./pages/FacultyBirthdaysPage";
import CollegeDownloadsPage from "./pages/CollegeDownloadsPage";
import EventTimelinePage from "./pages/EventTimelinePage";
import { FacultyLogin } from "./pages/faculty/login";
import { FacultyDashboard } from "./pages/faculty/dashboard";
import { FacultyTimetable } from "./pages/faculty/timetable";
import { FacultyAttendance } from "./pages/faculty/attendance";
import { FacultySession } from "./pages/faculty/session";
import { FacultyProfile } from "./pages/faculty/profile";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/app" component={TimetableApp} />
      <Route path="/about-developer" component={AboutDeveloperPage} />
      <Route path="/privacy" component={PrivacyPolicyPage} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/more" component={MorePage} />
      <Route path="/profile" component={ProfilePage} />
      <Route path="/friends" component={FriendsPage} />
      <Route path="/faculty-birthdays" component={FacultyBirthdaysPage} />
      <Route path="/event-timeline" component={EventTimelinePage} />
      <Route path="/downloads" component={CollegeDownloadsPage} />
      <Route path="/faculty" component={FacultyMembersPage} />
      <Route path="/faculty/login" component={FacultyLogin} />
      <Route path="/faculty/dashboard" component={FacultyDashboard} />
      <Route path="/faculty/timetable" component={FacultyTimetable} />
      <Route path="/faculty/attendance" component={FacultyAttendance} />
      <Route path="/faculty/attendance/:rest?" component={FacultySession} />
      <Route path="/faculty/profile" component={FacultyProfile} />
      <Route path="/vacant-rooms" component={VacantRoomsPage} />
      <Route path="/campus" component={CampusPage} />
      <Route path="/attendance" component={AttendancePage} />
      <Route path="/mark-attendance" component={MarkAttendancePage} />
      <Route path="/mark-attendance/:sessionId" component={MarkAttendancePage} />
      <Route path="/syllabus" component={SyllabusPage} />
      <Route path="/papers" component={PreviousPapersPage} />
      <Route path="/download" component={DownloadPage} />
      <Route path="/learn" component={Learn} />
      <Route path="/learn/login" component={Learn} />
      <Route path="/learn/teachers" component={Learn} />
      <Route path="/learn/teachers/:id" component={Learn} />
      <Route path="/learn/courses" component={Learn} />
      <Route path="/learn/profile" component={Learn} />
      <Route path="/learn/watch/:id" component={Learn} />
      <Route path="/learn/admin" component={Learn} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable>
        <TooltipProvider>
          <Toaster />
          <Router />
          <ScrollToTop />
          <Analytics />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
