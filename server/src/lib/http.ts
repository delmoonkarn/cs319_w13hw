import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import { Prisma } from "@prisma/client";

/** An error with an HTTP status. Thrown from a route, it becomes `{ error: message }` with that status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Validates `data` with a zod schema, or throws 400 with the first problem. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, `${where}${issue?.message ?? "Invalid request"}`);
  }
  return result.data;
}

/** A positive whole number from the URL, e.g. /api/anime/:id */
export const idParam = z.coerce
  .number({ error: "Expected a numeric id" })
  .int("Expected a numeric id")
  .positive("Expected a numeric id");

/** Unknown routes: 404 as JSON. */
export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
};

/** Every error ends up here: HttpError keeps its status, unique-constraint clashes are 409, the rest 500. */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    res.status(409).json({ error: "That already exists." });
    return;
  }
  // Broken JSON in the request body
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "The request body is not valid JSON." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
};
