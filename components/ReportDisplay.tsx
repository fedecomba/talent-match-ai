// Fix: Add global declarations for window properties from external libraries
declare global {
  interface Window {
    jspdf: any;
    html2canvas: any;
    marked: {
      parse: (markdown: string) => string;
    };
  }
}

import React, { useMemo, useRef, useState } from 'react';
import { SpinnerIcon, DocumentIcon, SaveIcon, CheckCircleIcon, ExclamationTriangleIcon, XCircleIcon, DownloadIcon, ChevronDownIcon } from './icons';

const parseReport = (report) => {
    if (!report) return null;

    const titleMatch = report.match(/\*\*1\. TÍTULO DEL INFORME:\*\*\s*([\s\S]*?)(?=\n\n---)/);
    const summaryMatch = report.match(/\*\*2\. RESUMEN EJECUTIVO Y RECOMENDACIÓN:\*\*\s*([\s\S]*?)(?=\n\n\|)/);
    const rankingTableMatch = report.match(/\*\*2\. RANKING DE CANDIDATOS Y RECOMENDACIÓN FINAL:\*\*\s*([\s\S]*?)(?=\n\n---)/);
    const comparisonTableMatch = report.match(/\*\*3\. TABLA COMPARATIVA DE RIESGOS Y FORTALEZAS:\*\*\s*([\s\S]*?)(?=\n\n---)/);
    const analysisMatch = report.match(/\*\*3\. ANÁLISIS DETALLADO:\*\*\s*([\s\S]*?)(?=\n\n---)/);
    const nextStepMatch = report.match(/\*\*4\. SIGUIENTE PASO SUGERIDO[^:]*:\*\*\s*([\s\S]*)/);
    
    const isComparative = !!rankingTableMatch;
    
    // Regex to capture recommendation details from a single-candidate report table.
    // It's improved to avoid accidentally capturing the markdown separator line.
    const recommendationTableMatch = report.match(/\| Candidato\s*\| Puntuación General\s*\| Recomendación\s*\|[\s\S]*?\| ([^:].*?)\s*\| (.*?)\s*\| (.*?)\s*\|/);

    const recommendation = recommendationTableMatch ? recommendationTableMatch[3].trim() : (isComparative ? 'COMPARATIVE' : 'N/A');
    const score = recommendationTableMatch ? recommendationTableMatch[2].trim() : 'N/A';
    
    return {
        title: titleMatch ? titleMatch[1].trim() : 'Informe de Análisis',
        summary: summaryMatch ? summaryMatch[1].trim() : (rankingTableMatch ? rankingTableMatch[1].trim() : ''),
        analysis: analysisMatch ? analysisMatch[1].trim() : '',
        comparisonTable: comparisonTableMatch ? comparisonTableMatch[1].trim() : '',
        nextStep: nextStepMatch ? nextStepMatch[1].trim() : '',
        recommendation,
        score,
        isComparative,
    };
};

const renderMarkdown = (markdown, onGenerateInterviewScript) => {
    // Fix: Check for existence of marked on window object
    if (!window.marked) return { __html: '' };
    
    // Fix: Access marked.parse from window object
    let html = window.marked.parse(markdown);
    const placeholderRegex = /\[ACTION:GENERATE_INTERVIEW:([^\]]+)\]/g;
    html = html.replace(placeholderRegex, (match, candidateName) => {
        const trimmedName = candidateName.trim();
        return `
            <button 
              class="generate-interview-btn bg-fyo-teal text-white text-xs font-bold py-1 px-3 rounded-full hover:bg-fyo-blue transition-colors duration-200"
              data-candidate-name="${trimmedName}"
            >
              Generar Guion
            </button>
        `;
    });
    return { __html: html };
};

const VerdictCard = ({ recommendation, score }) => {
    const verdictData = useMemo(() => {
        const recLower = recommendation.toLowerCase();
        if (recLower.includes('proceder a entrevista')) {
            return {
                text: 'PROCEDER A ENTREVISTA',
                color: 'green',
                Icon: CheckCircleIcon,
            };
        }
        if (recLower.includes('revisar con atención')) {
            return {
                text: 'REVISAR CON ATENCIÓN',
                color: 'yellow',
                Icon: ExclamationTriangleIcon,
            };
        }
        if (recLower.includes('rechazar')) {
            return {
                text: 'RECHAZAR',
                color: 'red',
                Icon: XCircleIcon,
            };
        }
        // This case is now unlikely to be shown, but kept as a fallback.
        return {
            text: 'INFORME DISPONIBLE',
            color: 'blue',
            Icon: DocumentIcon,
        };
    }, [recommendation]);
    
    const colors = {
        green: 'bg-green-50 border-green-200 text-green-800',
        yellow: 'bg-yellow-50 border-yellow-200 text-yellow-800',
        red: 'bg-red-50 border-red-200 text-red-800',
        blue: 'bg-blue-50 border-blue-200 text-blue-800',
    }

    const { text, color, Icon } = verdictData;

    return (
        <div className={`p-4 rounded-lg border-2 ${colors[color]} flex items-center gap-4`}>
            <div className="flex-shrink-0">
                <Icon className={`h-10 w-10 text-${color}-500`} />
            </div>
            <div>
                <h3 className="font-bold text-lg">{text}</h3>
                {score !== 'N/A' && <p className="text-sm">Puntuación General: <strong>{score}</strong></p>}
            </div>
        </div>
    )
};

// Fix: Explicitly type component props using React.PropsWithChildren to correctly handle the 'children' prop.
const AccordionSection = ({ title, children, isOpen, onToggle }: React.PropsWithChildren<{
  title: string;
  isOpen: boolean;
  onToggle: () => void;
}>) => {
  const contentRef = useRef(null);
  return (
    <div className="bg-white rounded-lg border border-gray-border shadow-sm mt-4 overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex justify-between items-center p-4 text-left"
        aria-expanded={isOpen}
      >
        <h3 className="text-lg font-bold text-fyo-blue">{title}</h3>
        <ChevronDownIcon className={`h-6 w-6 text-gray-500 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      <div
        ref={contentRef}
        style={{ maxHeight: isOpen ? `${contentRef.current?.scrollHeight}px` : '0px' }}
        className="transition-[max-height] duration-500 ease-in-out overflow-hidden"
      >
        <div className="p-6 border-t border-gray-200">
          {children}
        </div>
      </div>
    </div>
  );
};


export const ReportDisplay = ({ report, isLoading, onGenerateInterviewScript, onSave, isSaved, isViewingSaved }) => {
  const reportContainerRef = useRef(null);
  const [openSections, setOpenSections] = useState(new Set(['summary']));
  
  const parsedData = useMemo(() => {
    const data = parseReport(report);
    if(data) {
        // Reset open sections when a new report is generated
        setOpenSections(new Set(['summary']));
    }
    return data;
  }, [report]);

  const toggleSection = (sectionId) => {
      setOpenSections(prev => {
        const newSet = new Set(prev);
        if (newSet.has(sectionId)) {
          newSet.delete(sectionId);
        } else {
          newSet.add(sectionId);
        }
        return newSet;
      });
    };

  const handleReportClick = (e) => {
    const target = e.target;
    const button = target.closest('.generate-interview-btn');
    if (button && button.getAttribute('data-candidate-name')) {
      const candidateName = button.getAttribute('data-candidate-name');
      if(candidateName) {
        onGenerateInterviewScript(candidateName);
      }
    }
  };

  const handleDownloadPdf = () => {
    // Fix: Check for existence of jspdf and html2canvas on window object
    if (!reportContainerRef.current || !window.jspdf || !window.html2canvas) {
        console.error("Dependencias de generación de PDF no encontradas.");
        return;
    }
    
    // Fix: Access jspdf and html2canvas from window object
    const { jsPDF } = window.jspdf;
    const html2canvas = window.html2canvas;

    const reportElement = reportContainerRef.current;
    const title = parsedData?.title || 'Informe_Candidato';
    const fileName = `${title.replace(/\s+/g, '_')}.pdf`;

    html2canvas(reportElement, {
        scale: 2, 
        useCORS: true,
        scrollY: -window.scrollY
    }).then((canvas) => {
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
            orientation: 'portrait',
            unit: 'pt',
            format: 'a4'
        });

        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const canvasWidth = canvas.width;
        const canvasHeight = canvas.height;
        const ratio = canvasWidth / pdfWidth;
        const imgHeight = canvasHeight / ratio;

        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft > 0) {
            position -= pdfHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
            heightLeft -= pdfHeight;
        }

        pdf.save(fileName);
    });
  };


  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-gray-text">
          <SpinnerIcon />
          <p className="mt-4 text-lg">Generando el informe...</p>
          <p className="text-sm">Esto puede tardar unos segundos.</p>
        </div>
      );
    }

    if (!report || !parsedData) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-center text-gray-text">
            <DocumentIcon />
            <h3 className="text-xl font-semibold text-dark-text mt-4">Resultados del Análisis</h3>
            <p className="mt-2 max-w-md">
                Los resultados del análisis de documentos se mostrarán aquí.
            </p>
        </div>
      );
    }
    
    const { title, summary, analysis, comparisonTable, nextStep, recommendation, score, isComparative } = parsedData;

    return (
        <div >
            <div className="flex justify-between items-start">
                <h2 className="text-2xl font-bold text-dark-text">{title}</h2>
                <div className="flex items-center gap-2 flex-shrink-0">
                    {!isViewingSaved && (
                        <button 
                            onClick={onSave}
                            disabled={isSaved}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold border rounded-md transition-all duration-200 transform hover:scale-105 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-300 bg-white hover:bg-light-blue text-fyo-blue border-fyo-blue"
                        >
                            <SaveIcon />
                            {isSaved ? 'Guardado ✓' : 'Guardar'}
                        </button>
                    )}
                    {report && (
                       <button
                           onClick={handleDownloadPdf}
                           className="p-2 text-gray-500 hover:text-fyo-blue rounded-full hover:bg-light-blue transition-all duration-200 transform hover:scale-110"
                           aria-label="Descargar Informe como PDF"
                       >
                           <DownloadIcon />
                       </button>
                    )}
                </div>
            </div>
            
            <div ref={reportContainerRef} onClick={handleReportClick}>
                {!isComparative && (
                    <div className="mt-6">
                        <VerdictCard recommendation={recommendation} score={score} />
                    </div>
                )}
                
                {(summary || analysis) && (
                    <AccordionSection 
                        title={summary ? 'Resumen y Recomendación' : 'Análisis Detallado'}
                        isOpen={openSections.has('summary')}
                        onToggle={() => toggleSection('summary')}
                    >
                        <div
                            className="prose prose-slate max-w-none"
                            dangerouslySetInnerHTML={renderMarkdown(summary || analysis, onGenerateInterviewScript)}
                        />
                    </AccordionSection>
                )}
            
                {comparisonTable && (
                    <AccordionSection 
                        title="Tabla Comparativa"
                        isOpen={openSections.has('comparison')}
                        onToggle={() => toggleSection('comparison')}
                    >
                        <div
                            className="prose prose-slate max-w-none prose-table:w-full prose-table:border prose-table:border-gray-200 prose-thead:bg-gray-50 prose-th:p-2 prose-th:border-b-2 prose-td:p-2 prose-td:border-b"
                            dangerouslySetInnerHTML={renderMarkdown(comparisonTable, onGenerateInterviewScript)}
                        />
                    </AccordionSection>
                )}

                {nextStep && (
                    <AccordionSection 
                        title="Siguiente Paso Sugerido"
                        isOpen={openSections.has('nextStep')}
                        onToggle={() => toggleSection('nextStep')}
                    >
                        <div
                            className="prose prose-slate max-w-none"
                            dangerouslySetInnerHTML={renderMarkdown(nextStep, onGenerateInterviewScript)}
                        />
                    </AccordionSection>
                )}
            </div>
        </div>
    );
  };

  return (
    <section className="bg-gray-100 p-6 rounded-lg border border-gray-border shadow-inner min-h-[500px] lg:min-h-0 overflow-y-auto">
        {renderContent()}
    </section>
  );
};