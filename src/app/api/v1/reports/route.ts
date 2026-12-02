import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import {
  buildReportData,
  exportReportToCSV,
  exportReportToPDF,
  exportReportToXLSX,
  type ReportType,
} from "@/services/report.service";
import { handleApiError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const session = await requireSession();
    const sp = new URL(request.url).searchParams;
    const type = (sp.get("type") ?? "monthly") as ReportType;
    const format = (sp.get("format") ?? "json").toLowerCase();
    const now = new Date();
    const year = Number(sp.get("year") ?? now.getUTCFullYear());
    const month = Number(sp.get("month") ?? now.getUTCMonth() + 1);
    const startRaw = sp.get("start");
    const endRaw = sp.get("end");

    const report = await buildReportData(session.sub, {
      type,
      year,
      month,
      start: startRaw ? new Date(startRaw) : undefined,
      end: endRaw ? new Date(endRaw) : undefined,
    });
    const fileNameBase = `vertice_${type}_${year}_${String(month).padStart(2, "0")}`;

    if (format === "csv") {
      const csv = exportReportToCSV(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileNameBase}.csv"`,
        },
      });
    }

    if (format === "xlsx") {
      const bytes = await exportReportToXLSX(report);
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${fileNameBase}.xlsx"`,
        },
      });
    }

    if (format === "pdf") {
      const bytes = await exportReportToPDF(report);
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${fileNameBase}.pdf"`,
        },
      });
    }

    return jsonOk({ report });
  } catch (error) {
    return handleApiError(error);
  }
}
