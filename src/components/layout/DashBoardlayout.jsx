import React, { useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { Outlet, useLocation } from "react-router-dom";
import { navSections } from "./navSections";
import useLivePermissions from "../../hooks/useLivePermissions";

const pageNameMap = {
  "/dashboard": "Dashboard",
  "/mentor": "Mentors",
  "/modules": "Modules",
  "/all_users": "All Users",
  "/subscribers": "Subscribers",
  "/all_orders": "All Orders",
  "/support_tickets": "Support Tickets",
  "/permissions": "Permissions",
  "/staff" :"Staff",
  "/roles": "Roles",
  "/counseling":"Counseling",
  "/personality-test":"Personality Test",
  "/stream": "Stream",
  "/categories": "Categories",
  "/2ndcategories": "Secondary Categories",
  "/subcategories": "Sub Categories",
  "/details": "Details",
  "/salary": "Salary Range",
  "/jobscope": "Job Scope",
  "/pathtype": "Path Type",
  "/careerpath": "Career Path",
  "/entranceexam": "Entrance Exam",
  "/institution": "Institution",
  "/scholarship": "Scholarship",
  "/masterclass": "Master Class",
  "/studyabroad": "Study Abroad",
  "/careerplan": "Career Plan",
  "/bookings": "Bookings",
  "/plans": "Plans",
  "/subscriptions": "Subscriptions",
  "/services": "Services",
  "/allcountries": "All Countries",
  "/states": "States",
  "/districts": "Districts",
  "/transactions": "Transactions",
  "/loginactivities": "Login Activities",
  "/notifications": "Notifications",
  "/logo-favicon": "Logo & Favicon",
  "/email-notification/alltemplates": "All Templates",
  "/email-notification/globaltemplates": "Global Template",
  "/email-notification/emailconfig": "Email Config",
  "/email-notification/smsconfig": "SMS Config",
  "/jobs": "Job",
  "/job-applications": "Job Application",
  "/quiz": "Quiz",
  "/globalsettings": "Global Settings",
  "/profile": "Profile",
  "/language": "Language",
  "/seo": "SEO",
  "/social-credential": "Social Credential",
  "/domains": "Domains",
  "/careers": "Careers",
  "/career-paths": "Career Paths",
  "/career-categories": "Career Categories",
  "/institutes": "Institutes",
  "/student-management": "Student Management",
  "/questions": "Questions",
  "/sections": "Sections",
  "/newsletter": "Newsletter",
  "/assessment": "Assessments",
  "/admin/psychometric-assessments": "Assessments",
  "/admin/psychometric-sections": "Sections",
  "/admin/psychometric-questions": "Questions",
  "/admin/psychometric-career-clusters": "Career Clusters",
  "/admin/psychometric-attempts": "Student Attempts",
};

function getActivePage(pathname) {
  if (pathname === "/all_users/subscribers") {
    return "Subscribers";
  }

  if (pathname.startsWith("/all_users")) {
    return "All Users";
  }

  if (pathname.startsWith("/all_orders")) {
    return "All Orders";
  }

  if (pathname.startsWith("/support_tickets")) {
    return "Support Tickets";
  }

  if (pathname.startsWith("/email-notification")) {
    return pageNameMap[pathname] || "Email & Notification";
  }

  if (pathname.startsWith("/language")) {
    return "Language";
  }

  if (pathname.startsWith("/jobs")) {
    return "Job";
  }

  if (pathname.startsWith("/details")) {
    return "Details";
  }

  if (pathname.startsWith("/quiz")) {
    return "Quiz";
  }

  if (pathname.startsWith("/admin/psychometric-assessments")) {
    if (pathname.includes("/sections")) return "Sections";
    if (pathname.includes("/questions")) return "Questions";
    return "Assessments";
  }

  if (pathname.startsWith("/admin/psychometric-sections")) {
    return "Sections";
  }

  if (pathname.startsWith("/admin/psychometric-questions")) {
    return "Questions";
  }

  if (pathname.startsWith("/admin/psychometric-career-clusters")) {
    return "Career Clusters";
  }

  if (pathname.startsWith("/admin/psychometric-attempts")) {
    return "Student Attempts";
  }

  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const matchesPrefix = (base) =>
    normalizedPath === base || normalizedPath.startsWith(`${base}/`);

  // Prefer the sidebar definition so the header title and the sidebar
  // highlight always agree (longest matching path prefix wins).
  let bestNav = null;
  navSections.forEach((section) =>
    section.items.forEach((item) => {
      if (item.path && matchesPrefix(item.path) && (!bestNav || item.path.length > bestNav.path.length)) {
        bestNav = item;
      }
    })
  );
  if (bestNav) {
    return bestNav.name;
  }

  if (pageNameMap[normalizedPath]) {
    return pageNameMap[normalizedPath];
  }

  // Unmapped sub-routes fall back to the longest mapped parent path.
  const mappedPrefix = Object.keys(pageNameMap)
    .filter((base) => base !== "/" && matchesPrefix(base))
    .sort((a, b) => b.length - a.length)[0];
  if (mappedPrefix) {
    return pageNameMap[mappedPrefix];
  }

  return "Dashboard";
}

const DashBoardlayout = () => {
    const location = useLocation();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
    const activePage = getActivePage(location.pathname);
    useLivePermissions();

  return (
   <div className="flex h-screen bg-[#f9fafd] overflow-hidden font-body">
         <Sidebar
           activePage={activePage}
           setActivePage={() => {}}
           collapsed={sidebarCollapsed}
           setCollapsed={setSidebarCollapsed}
           mobileOpen={mobileSidebarOpen}
           onMobileClose={() => setMobileSidebarOpen(false)}
         />
         <div className={`flex min-w-0 flex-col flex-1 overflow-hidden transition-all duration-300 ${
           sidebarCollapsed ? "lg:ml-[72px]" : "lg:ml-[240px]"
         }`}>
           <Header
             activePage={activePage}
             onMenuClick={() => setMobileSidebarOpen(true)}
           />
           <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5 lg:p-6">
             <Outlet/>
           </main>
         </div>
       </div>
  )
}

export default DashBoardlayout
