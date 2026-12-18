import {
  BrowserRouter as Router,
  Routes,
  Route,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { ConversationProvider } from "@elevenlabs/react";
import { useEffect } from "react";

declare global {
  interface Window {
    __ihlMetricoolTrack?: () => void;
  }
}
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import About from "./pages/About";
import Solutions from "./pages/Solutions";
import LoanProgramDetailPage from "./pages/LoanProgramDetail";
import HowItWorks from "./pages/HowItWorks";
import Contact from "./pages/Contact";
import ContactUs from "./pages/ContactUs";
import RequestACall from "./pages/RequestACall";
import RealtorPartnership from "./pages/RealtorPartnership";
import FreeConsultation from "./pages/FreeConsultation";
import LoanSimulator from "./pages/LoanSimulator";
import BuyVsWaitAnalyzer from "./pages/BuyVsWaitAnalyzer";
import RefinanceRealMath from "./pages/RefinanceRealMath";
import TrueCostOfWaiting from "./pages/tools/TrueCostOfWaiting";
import BuyVsRent from "./pages/tools/BuyVsRent";
import PrincipalAccelerator from "./pages/tools/PrincipalAccelerator";
import ReverseMortgagePlanner from "./pages/tools/ReverseMortgagePlanner";
import HelocPlanner from "./pages/tools/HelocPlanner";
import ConventionalVsFHA from "./pages/tools/ConventionalVsFHA";
import CreditScoreROI from "./pages/tools/CreditScoreROI";
import SelfEmployedQualifier from "./pages/tools/SelfEmployedQualifier";
import RateLockEngine from "./pages/tools/RateLockEngine";
import HomebuyingPowerMap from "./pages/tools/HomebuyingPowerMap";
import WealthTracker from "./pages/tools/WealthTracker";
import DealDeskEntry from "./DealDeskEntry";
import OfferOptimizer from "./pages/deal-desk/OfferOptimizer";
import ClientQualifier from "./pages/deal-desk/ClientQualifier";
import ListingBoost from "./pages/deal-desk/ListingBoost";
import AssumableCalculator from "./pages/deal-desk/AssumableCalculator";
import SellerNetSheet from "./pages/deal-desk/SellerNetSheet";
import DealDeskPlaybook from "./pages/deal-desk/DealDeskPlaybook";
import LoanMatchmaker from "./pages/deal-desk/LoanMatchmaker";
import NARScripts from "./pages/deal-desk/NARScripts";
import DealRescue from "./pages/deal-desk/DealRescue";
import SmartTools from "./pages/SmartTools";
import KnowledgeCenter from "./pages/KnowledgeCenter";
import { MortgageAgentProvider } from "./components/agent/MortgageAgentProvider";
import { AgentV2Provider } from "./context/AgentV2Provider";
import MortgageConcierge from "./components/MortgageConcierge";
import AnalyticsDashboard from "./pages/AnalyticsDashboard";
import MADashboard from "./pages/MADashboard";
import CareersPage from "./pages/CareersPage";
import CareersAssetCapture from "./pages/CareersAssetCapture";
import PrivacyPolicyPage from "./pages/compliance/PrivacyPolicyPage";
import SmsTermsPage from "./pages/compliance/SmsTermsPage";
import TermsOfUsePage from "./pages/compliance/TermsOfUsePage";
import LicensingPage from "./pages/compliance/LicensingPage";
import EqualHousingPage from "./pages/compliance/EqualHousingPage";
import { SarahCareersFloating } from "./components/careers/SarahCareersFloating";
import { shouldShowCareersSarahUi } from "./config/careersSarah";
import {
  shouldShowGlobalFooter,
  shouldShowGlobalNavbar,
  shouldShowSarah,
} from "./config/advisorChrome";
import { AdvisorSiteLayout } from "./layouts/AdvisorSiteLayout";
import { AdvisorHomePage } from "./pages/advisor/AdvisorHomePage";
import { AdvisorAboutPage } from "./pages/advisor/AdvisorAboutPage";
import { AdvisorLoanSolutionsPage } from "./pages/advisor/AdvisorLoanSolutionsPage";
import { AdvisorSmartToolsPage } from "./pages/advisor/AdvisorSmartToolsPage";
import { AdvisorResourcesPage } from "./pages/advisor/AdvisorResourcesPage";
import { AdvisorContactPage } from "./pages/advisor/AdvisorContactPage";

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const MetricoolPageViews = () => {
  const location = useLocation();
  useEffect(() => {
    window.__ihlMetricoolTrack?.();
  }, [location.pathname, location.search, location.hash]);
  return null;
};

const FooterWhenNotAnalytics = () => {
  const { pathname } = useLocation();
  if (!shouldShowGlobalFooter(pathname)) {
    return null;
  }
  return <Footer />;
};

const AppContent = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const showGlobalNavbar = shouldShowGlobalNavbar(location.pathname);
  const showSarah = shouldShowSarah(location.pathname);

  return (
    <>
      <ScrollToTop />
      <MetricoolPageViews />
      {location.pathname === "/careers" && shouldShowCareersSarahUi(searchParams) && (
        <SarahCareersFloating />
      )}
      {showSarah && <MortgageConcierge />}
      <div className="min-h-screen bg-white font-sans text-slate-900 selection:bg-slate-900 selection:text-white">
        {showGlobalNavbar && <Navbar />}
        <main>
          <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ES" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/solutions" element={<Solutions />} />
          <Route path="/solutions/programs/:programId" element={<LoanProgramDetailPage />} />
          <Route path="/how-we-work" element={<HowItWorks />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/contact-us" element={<ContactUs />} />
          <Route path="/request-a-call" element={<RequestACall />} />
          <Route path="/realtor-partnership" element={<RealtorPartnership />} />
          <Route path="/free-consultation" element={<FreeConsultation />} />
          <Route path="/free-consultation/es" element={<FreeConsultation />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/sms-terms" element={<SmsTermsPage />} />
          <Route path="/terms-of-use" element={<TermsOfUsePage />} />
          <Route path="/licensing" element={<LicensingPage />} />
          <Route path="/equal-housing" element={<EqualHousingPage />} />
          <Route path="/careers" element={<CareersPage />} />
          <Route path="/careers-asset-capture/:asset" element={<CareersAssetCapture />} />
          <Route path="/smart-tools" element={<SmartTools />} />
          <Route path="/knowledge-center" element={<KnowledgeCenter />} />
          <Route path="/analytics" element={<AnalyticsDashboard />} />
          <Route path="/loan-structure-simulator" element={<LoanSimulator />} />
          <Route path="/buy-vs-wait" element={<BuyVsWaitAnalyzer />} />
          <Route path="/refinance-real-math" element={<RefinanceRealMath />} />
          <Route path="/tools/true-cost-of-waiting" element={<TrueCostOfWaiting />} />
          <Route path="/tools/buy-vs-rent" element={<BuyVsRent />} />
          <Route path="/tools/principal-accelerator" element={<PrincipalAccelerator />} />
          <Route path="/tools/reverse-mortgage-planner" element={<ReverseMortgagePlanner />} />
          <Route path="/tools/heloc-planner" element={<HelocPlanner />} />
          <Route path="/tools/conventional-vs-fha" element={<ConventionalVsFHA />} />
          <Route path="/tools/credit-score-roi" element={<CreditScoreROI />} />
          <Route path="/tools/self-employed-qualifier" element={<SelfEmployedQualifier />} />
          <Route path="/tools/rate-lock-engine" element={<RateLockEngine />} />
          <Route path="/tools/homebuying-power-map" element={<HomebuyingPowerMap />} />
          <Route path="/tools/wealth-tracker" element={<WealthTracker />} />
          <Route path="/deal-desk/playbook" element={<DealDeskPlaybook />} />
          <Route path="/deal-desk/offer-optimizer" element={<OfferOptimizer />} />
          <Route path="/deal-desk/client-qualifier" element={<ClientQualifier />} />
          <Route path="/deal-desk/listing-boost" element={<ListingBoost />} />
          <Route path="/deal-desk/assumable-calculator" element={<AssumableCalculator />} />
          <Route path="/deal-desk/net-sheet" element={<SellerNetSheet />} />
          <Route path="/deal-desk/loan-matchmaker" element={<LoanMatchmaker />} />
          <Route path="/deal-desk/nar-scripts" element={<NARScripts />} />
          <Route path="/deal-desk/deal-rescue" element={<DealRescue />} />
          <Route path="/deal-desk" element={<DealDeskEntry />} />
          <Route path="/ma-dashboard" element={<MADashboard />} />
          {/* Registered advisor slugs only — unknown /:advisorSlug redirects home via layout */}
          <Route path="/alma-jaramillo" element={<AdvisorSiteLayout />}>
            <Route index element={<AdvisorHomePage />} />
            <Route path="about" element={<AdvisorAboutPage />} />
            <Route path="loan-solutions" element={<AdvisorLoanSolutionsPage />} />
            <Route path="tools" element={<AdvisorSmartToolsPage />} />
            <Route path="resources" element={<AdvisorResourcesPage />} />
            <Route path="contact" element={<AdvisorContactPage />} />
          </Route>
          </Routes>
        </main>
        <FooterWhenNotAnalytics />
      </div>
    </>
  );
};

export default function App() {
  return (
    <Router>
      <ConversationProvider>
        <MortgageAgentProvider>
          <AgentV2Provider>
            <AppContent />
          </AgentV2Provider>
        </MortgageAgentProvider>
      </ConversationProvider>
    </Router>
  );
}
