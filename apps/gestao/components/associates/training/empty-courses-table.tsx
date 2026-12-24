import { Link } from "@geas/ui/components/link";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import type { TrainingCourse } from "@/lib/associates/training";
import { dateBR } from "@/lib/format";
import { CourseDates } from "./plan-table";

/**
 * Cursos do ano sem ninguém previsto. Data e curso usam as larguras de Data e Adulto da previsão (`PlanTable`), para as
 * duas tabelas da tela ficarem com as colunas no mesmo lugar; no celular, tudo sob o nome.
 */
export function EmptyCoursesTable({
  courses,
  year,
  today,
  canOpenEvent,
}: {
  courses: TrainingCourse[];
  year: number;
  today: string;
  canOpenEvent: boolean;
}) {
  return (
    <Table className="max-md:min-w-0">
      <TableCaption className="sr-only">Cursos de {year} sem ninguém previsto</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead className="hidden w-28 md:table-cell">Data</TableHead>
          <TableHead className="md:w-[30%]">Curso</TableHead>
          <TableHead className="hidden md:table-cell">Local</TableHead>
          <TableHead className="w-32 md:w-40">Inscrições até</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {courses.map((course) => (
          <TableRow key={course.id}>
            <TableCell className="hidden align-top md:table-cell">
              <CourseDates course={course} year={year} />
            </TableCell>
            <TableCell className="align-top whitespace-normal">
              {canOpenEvent ? (
                <Link href={`/acoes/eventos?ano=${year}#evento-${course.id}`} className="font-medium hover:underline">
                  {course.title}
                </Link>
              ) : (
                <span className="font-medium">{course.title}</span>
              )}
              <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground md:hidden">
                <CourseDates course={course} year={year} />
                {course.location && <span>{course.location}</span>}
              </span>
            </TableCell>
            <TableCell className="hidden align-top whitespace-normal md:table-cell">
              {course.location ?? <span className="text-muted-foreground">—</span>}
            </TableCell>
            <TableCell className="align-top num">
              {course.registrationUntil ? (
                <span className={cn(course.registrationUntil < today && "text-destructive")}>
                  {dateBR(course.registrationUntil)}
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
