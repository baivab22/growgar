import Hero from "../../components/students/Hero";
import Companies from "../../components/students/Companies";
import HomeCollections from "../../components/students/HomeCollections";
import TestemonialsSection from "../../components/students/TestemonialsSection";
import CallToAction from "../../components/students/CallToAction";
import Footer from "../../components/students/Footer";

function Home() {
  return (
    <main className="flex flex-col text-left">
      <Hero />
      <Companies />
      <HomeCollections />
      <TestemonialsSection />
      <CallToAction />
      <Footer />
    </main>
  );
}

export default Home;
