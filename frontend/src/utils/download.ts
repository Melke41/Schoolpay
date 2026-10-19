/**
 * Triggers a file download in the browser.
 * Centralizes all blob download logic across SchoolPay.
 */
export const triggerFileDownload = (
    data: Blob | ArrayBuffer,
    filename: string,
    mimeType: string
): void => {
    const blob = data instanceof Blob 
        ? data 
        : new Blob([data], { type: mimeType });

    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
};

export const downloadPdf = (
    data: Blob | ArrayBuffer,
    filename: string
): void => {
    triggerFileDownload(data, filename, 'application/pdf');
};

export const downloadExcel = (
    data: Blob | ArrayBuffer,
    filename: string
): void => {
    triggerFileDownload(
        data, 
        filename,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
};

export const downloadCsv = (
    data: Blob | ArrayBuffer,
    filename: string
): void => {
    triggerFileDownload(data, filename, 'text/csv');
};
