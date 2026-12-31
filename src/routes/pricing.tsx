import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Check, ShieldCheck, Sparkles, ArrowRight } from "lucide-react";
import { SEO } from "@/components/SEO";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { FAQBlock } from "@/components/FAQBlock";
import { faqsByCategory } from "@/lib/faq-data";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "PanoPublish Pricing — 360° Virtual Tour & Street View Plans" },
      {
        name: "description",
        content:
          "Compare PanoPublish plans from ₹499/month for Google Street View. Check active tour, photo and team limits before starting a 7-day free trial.",
      },
    ],
  }),
  component: PricingPage,
});

const pricingPlans = [
  {
    name: "Basic Plan",
    price: "499",
    description: "Ideal for independent photographers starting with Google Street View.",
    features: [
      "Up to 5 Active Tours",
      "30 Photos Per Tour",
      "Standard Nadir Blur Editor",
      "Direct Street View Publishing",
      "Email Support",
    ],
    ctaText: "Start Free Trial",
    popular: false,
  },
  {
    name: "Pro Plan",
    price: "1,499",
    description: "Perfect for active agencies, local guides, and freelance publishers.",
    features: [
      "Up to 20 Active Tours",
      "3 Team Logins",
      "200 Photos Per Tour",
      "Custom Tours & 1-Click Converter",
      "Custom Logo Nadir Branding",
      "Priority WhatsApp Support (IST)",
    ],
    ctaText: "Start Free Trial",
    popular: true,
  },
  {
    name: "Agency Plan",
    price: "2,999",
    description: "Designed for large media networks, real estate groups, and hotels.",
    features: [
      "Up to 50 Active Tours",
      "10 Team Logins",
      "Unlimited Photos",
      "Custom Tours & 1-Click Converter",
      "White-Label Client Presentation",
      "Dedicated Account Manager",
    ],
    ctaText: "Start Free Trial",
    popular: false,
  },
];

function PricingPage() {
  const schema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "PanoPublish",
    operatingSystem: "Web",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Virtual Tour Software",
    url: "https://panopublish.com/pricing/",
    description:
      "PanoPublish is a 360° virtual tour and Google Street View publishing platform for photographers, agencies, and businesses.",
    offers: pricingPlans.map((plan) => ({
      "@type": "Offer",
      name: plan.name,
      price: plan.price.replace(",", ""),
      priceCurrency: "INR",
      description: plan.description,
      url: "https://panopublish.com/pricing/",
    })),
  };

  return (
    <div className="min-h-screen bg-background flex flex-col font-sans antialiased text-foreground">
      <SEO
        title="PanoPublish Pricing — 360° Virtual Tour & Street View Plans"
        description="Compare PanoPublish plans from ₹499/month for Google Street View. Check active tour, photo and team limits before starting a 7-day free trial."
        canonical="https://panopublish.com/pricing/"
        schema={schema}
        breadcrumbs={[
          { name: "Home", url: "https://panopublish.com/" },
          { name: "Pricing", url: "https://panopublish.com/pricing/" },
        ]}
      />
      <PublicHeader />

      <main className="flex-1 py-16 md:py-24 bg-slate-50/50">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" /> 7-Day Free Trial • No Credit Card Required
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold font-serif text-foreground tracking-tight">
              PanoPublish Pricing & Free Trial Evaluation
            </h1>
            <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
              Transparent Indian Rupee (INR) monthly plans designed for 360° photographers,
              realtors, and digital agencies. Zero per-publish fees to Google Maps.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 items-stretch mb-16">
            {pricingPlans.map((plan) => (
              <div
                key={plan.name}
                className={`border rounded-2xl bg-white p-6 shadow-sm flex flex-col relative transition-all hover:shadow-md ${
                  plan.popular ? "border-2 border-primary scale-[1.03]" : "border-slate-200"
                }`}
              >
                {plan.popular && (
                  <div className="absolute top-0 right-6 -translate-y-1/2 bg-primary text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-sm">
                    Most Popular
                  </div>
                )}
                <div className="mb-6">
                  <h3 className="text-lg font-bold font-serif text-foreground">{plan.name}</h3>
                  <p className="text-xs text-muted-foreground mt-1 min-h-[32px]">
                    {plan.description}
                  </p>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-foreground">₹{plan.price}</span>
                    <span className="text-muted-foreground text-xs">/month</span>
                  </div>
                </div>
                <ul className="space-y-3 text-xs md:text-sm text-muted-foreground mb-8 flex-1">
                  {plan.features.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link to="/signup/">
                  <Button
                    variant={plan.popular ? "default" : "outline"}
                    className={`w-full font-bold ${plan.popular ? "shadow-lg shadow-primary/20" : ""}`}
                  >
                    {plan.ctaText}
                  </Button>
                </Link>
              </div>
            ))}
          </div>

          {/* Detailed Content & Free Virtual Tour Software Evaluation Section */}
          <section className="bg-white border rounded-2xl p-8 md:p-12 mb-16 shadow-sm space-y-8">
            <div className="space-y-3">
              <h2 className="text-2xl md:text-3xl font-bold font-serif text-foreground">
                Evaluating Free Virtual Tour Software vs PanoPublish Plans
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Start with the number of tours you need to keep active. Basic supports up to 5
                active tours with 30 photos each. For a 45-photo hotel walkthrough, choose Pro or
                Agency. Use the 7-day free trial to test your workflow before subscribing.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8 pt-4 border-t">
              <div className="space-y-3">
                <h3 className="font-bold text-base text-foreground font-serif">
                  What You Get During Your Free Evaluation
                </h3>
                <ul className="space-y-2 text-xs md:text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>Upload 360° equirectangular JPEG files up to 50MB.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>Automatic EXIF GPS parsing & visual yaw heading alignment.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>Browser-based nadir tripod blurring and logo disk placement.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>Test node path linking for multi-room walkthroughs.</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="font-bold text-base text-foreground font-serif">
                  Relevant Product & Comparison Guides
                </h3>
                <ul className="space-y-2.5 text-xs md:text-sm">
                  <li>
                    <Link
                      to="/$slug/"
                      params={{ slug: "google-street-view-publishing" }}
                      className="text-primary hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      Google Street View Publishing Software <ArrowRight className="h-3 w-3" />
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/$slug/"
                      params={{ slug: "cloudpano-alternative" }}
                      className="text-primary hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      CloudPano Alternative & Pricing Comparison <ArrowRight className="h-3 w-3" />
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/$slug/"
                      params={{ slug: "matterport-alternative" }}
                      className="text-primary hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      Matterport Alternative Guide (2026) <ArrowRight className="h-3 w-3" />
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/$slug/"
                      params={{ slug: "real-estate-virtual-tour-software" }}
                      className="text-primary hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      Real Estate Virtual Tour Software for Realtors{" "}
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            <div className="pt-6 border-t">
              <h3 className="font-bold text-lg font-serif text-foreground mb-4">
                Pricing Frequently Asked Questions
              </h3>
              <FAQBlock
                faqs={[...faqsByCategory("pricing"), ...faqsByCategory("billing")]}
                schemaId="pricing-page"
                className="space-y-3"
              />
              <div className="text-center pt-4">
                <Link to="/faq/" className="text-xs text-primary font-semibold hover:underline">
                  View all FAQs →
                </Link>
              </div>
            </div>
          </section>

          {/* Secure Checkout Note */}
          <div className="max-w-xl mx-auto border bg-white p-6 rounded-2xl shadow-sm text-center flex flex-col items-center justify-center gap-4">
            <div className="flex items-center gap-2 text-xs md:text-sm font-semibold text-foreground">
              <ShieldCheck className="h-5 w-5 text-green-600 shrink-0" />
              Secure Checkout via Razorpay
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              We process all subscriptions securely via Razorpay. Major credit cards, debit cards,
              Net Banking, and instant UPI transfers (GPay, PhonePe, Paytm) are fully supported with
              GST tax invoices.
            </p>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
