import { Nav } from "./components/Nav";
import { Hero } from "./components/Hero";
import { Story } from "./components/Story";
import { Menu } from "./components/Menu";
import { Gallery } from "./components/Gallery";
import { OrderOnline } from "./components/OrderOnline";
import { RiderApply } from "./components/RiderApply";
import { Visit } from "./components/Visit";
import { Feedback } from "./components/Feedback";
import { ClosingBanner, Footer } from "./components/Footer";
import { useReveal } from "./hooks/useReveal";

function App() {
  useReveal();

  return (
    <div className="bg-cream text-espresso font-body">
      <Nav />
      <main>
        <Hero />
        <Story />
        <Menu />
        <Gallery />
        <OrderOnline />
        <RiderApply />
        <Visit />
        <Feedback />
        <ClosingBanner />
      </main>
      <Footer />
    </div>
  );
}

export default App;

