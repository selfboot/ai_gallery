import React from "react";
import Link from "next/link";
import ResponsiveWebPImage from "@/app/components/ResponseImage";
import Projects from "@/app/config/project";
import { getDictionary } from "@/app/dictionaries";
import { SideAdComponent } from "@/app/components/AdComponent";
import MobileAdComponent from "@/app/_ads/MobileAdComponent";

const ProjectCard = async ({ title, description, image, images, localImages, link, lang }) => {
  const dict = await getDictionary(lang);
  const cover = images?.[lang] || image;
  const isGif = cover.toLowerCase().endsWith(".gif");
  const localizedLink = `/${lang}${link}`;

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden">
      <ResponsiveWebPImage src={cover} fallbackSrc={localImages?.[lang]} alt={dict[title] || title} isGif={isGif} priority={false} />
      <div className="p-4">
        <h3 className="text-lg font-semibold mb-2">
          <Link href={localizedLink} prefetch={false} className="hover:text-blue-700 hover:underline">
            {dict[title] || title}
          </Link>
        </h3>
        <p className="text-gray-600 mb-4">{dict[description] || description}</p>
        <Link
          href={localizedLink}
          prefetch={false}
          className="bg-blue-700 text-white px-4 py-2 rounded hover:bg-blue-800 transition"
        >
          {dict.try || "Try"}
        </Link>
      </div>
    </div>
  );
};

const ProjectGrid = async ({ category, lang }) => {
  const projectList = Projects[category] || [];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {projectList.map((project, index) => {
        if (index === 2) {
          return (
            <React.Fragment key={`ad-${index}`}>
              <ProjectCard {...project} lang={lang} />
              <div className="hidden md:relative md:block w-full bg-gray-100">
                <SideAdComponent format="rectangle" />
              </div>
              <MobileAdComponent slot="7437487022" className="rounded border border-gray-200 md:hidden" />
            </React.Fragment>
          );
        }
        return <ProjectCard key={project.id} {...project} lang={lang} />;
      })}
    </div>
  );
};

export default ProjectGrid;
