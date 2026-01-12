import './Button.css';

function Button({ children, variant = 'primary', className = '', disabled = false, ...props }) {
  const variantClass = 
    variant === 'primary' ? 'btn-primary' :
    variant === 'danger' ? 'btn-danger' :
    'btn-secondary';
  
  const baseClasses = `btn ${variantClass} ${disabled ? 'btn-disabled' : ''}`;
  
  return (
    <button 
      className={`${baseClasses} ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}

export default Button;
