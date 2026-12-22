import ProjectSections from '../components/ProjectSections';
import projectSections from '../utils/projects.json';

function Projects() {
  return (
    <ProjectSections
      sections={projectSections}
      intro={
        <>
          <i>“Playing a game is the voluntary attempt to overcome unnecessary obstacles.”</i>
          <br />— Bernard Suits
        </>
      }
    />
  );
}

export default Projects;
